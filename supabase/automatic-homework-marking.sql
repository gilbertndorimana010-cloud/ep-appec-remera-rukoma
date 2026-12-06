-- Automatic and mixed homework marking
-- Separate from the existing homework-security.sql

ALTER TABLE public.assignments
  ADD COLUMN IF NOT EXISTS results_released boolean NOT NULL DEFAULT false;

-- Preserve visibility of marks that were already graded before this feature.
UPDATE public.assignments a
SET results_released = true
WHERE EXISTS (
  SELECT 1
  FROM public.assignment_submissions s
  WHERE s.assignment_id = a.id
    AND (s.score IS NOT NULL OR s.status = 'graded')
);

ALTER TABLE public.assignment_submissions
  ADD COLUMN IF NOT EXISTS auto_score numeric(8,2),
  ADD COLUMN IF NOT EXISTS manual_score numeric(8,2),
  ADD COLUMN IF NOT EXISTS pending_review boolean NOT NULL DEFAULT false;

-- Student-visible questions. No answer keys or explanations are stored here.
CREATE TABLE IF NOT EXISTS public.assignment_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL
    REFERENCES public.assignments(id) ON DELETE CASCADE,
  question_text text NOT NULL,
  question_type text NOT NULL
    CHECK (question_type IN (
      'multiple_choice',
      'true_false',
      'short_answer',
      'written_response'
    )),
  options jsonb NOT NULL DEFAULT '[]'::jsonb,
  marks numeric(8,2) NOT NULL CHECK (marks > 0),
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS
  assignment_questions_id_assignment_uidx
  ON public.assignment_questions(id, assignment_id);

CREATE INDEX IF NOT EXISTS
  idx_assignment_questions_assignment_position
  ON public.assignment_questions(assignment_id, position);

-- Private answer keys. Students receive no table privileges.
CREATE TABLE IF NOT EXISTS public.assignment_question_keys (
  question_id uuid PRIMARY KEY
    REFERENCES public.assignment_questions(id) ON DELETE CASCADE,
  marking_mode text NOT NULL
    CHECK (marking_mode IN ('automatic', 'manual')),
  correct_answer jsonb,
  accepted_answers jsonb NOT NULL DEFAULT '[]'::jsonb,
  explanation text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Required composite key for secure submission-to-assignment linking.
CREATE UNIQUE INDEX IF NOT EXISTS
  assignment_submissions_id_assignment_uidx
  ON public.assignment_submissions(id, assignment_id);

-- One answer per question for each student submission.
CREATE TABLE IF NOT EXISTS public.assignment_submission_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL,
  question_id uuid NOT NULL,
  assignment_id uuid NOT NULL,
  answer jsonb,
  auto_score numeric(8,2) NOT NULL DEFAULT 0
    CHECK (auto_score >= 0),
  manual_score numeric(8,2)
    CHECK (manual_score IS NULL OR manual_score >= 0),
  is_correct boolean,
  awaiting_review boolean NOT NULL DEFAULT false,
  feedback text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT assignment_submission_answers_submission_fk
    FOREIGN KEY (submission_id, assignment_id)
    REFERENCES public.assignment_submissions(id, assignment_id)
    ON DELETE CASCADE,

  CONSTRAINT assignment_submission_answers_question_fk
    FOREIGN KEY (question_id, assignment_id)
    REFERENCES public.assignment_questions(id, assignment_id)
    ON DELETE CASCADE,

  CONSTRAINT assignment_submission_answers_unique
    UNIQUE (submission_id, question_id)
);

CREATE INDEX IF NOT EXISTS
  idx_assignment_submission_answers_submission
  ON public.assignment_submission_answers(submission_id);

CREATE INDEX IF NOT EXISTS
  idx_assignment_submission_answers_question
  ON public.assignment_submission_answers(question_id);

-- Students may read safe question content for their own class.
ALTER TABLE public.assignment_questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS
  "Students view questions for their own class"
  ON public.assignment_questions;

DROP POLICY IF EXISTS
  "Teachers view questions for their assigned homework"
  ON public.assignment_questions;

CREATE POLICY "Students view questions for their own class"
ON public.assignment_questions
FOR SELECT TO authenticated
USING (public.student_can_access_assignment(assignment_id));

CREATE POLICY "Teachers view questions for their assigned homework"
ON public.assignment_questions
FOR SELECT TO authenticated
USING (public.teacher_can_manage_assignment(assignment_id));

REVOKE ALL ON public.assignment_questions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.assignment_questions TO authenticated;
REVOKE ALL ON public.assignment_questions FROM anon;

-- Answer keys and student answer records are accessed through
-- authenticated server APIs using the Supabase service role only.
ALTER TABLE public.assignment_question_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignment_submission_answers ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.assignment_question_keys FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.assignment_submission_answers FROM PUBLIC, anon, authenticated;

GRANT ALL ON public.assignment_questions TO service_role;
GRANT ALL ON public.assignment_question_keys TO service_role;
GRANT ALL ON public.assignment_submission_answers TO service_role;



-- Enforce the combined automatic and manual score limit.
CREATE OR REPLACE FUNCTION public.validate_assignment_answer_marks()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  question_marks numeric(8,2);
BEGIN
  SELECT marks
  INTO question_marks
  FROM public.assignment_questions
  WHERE id = NEW.question_id
    AND assignment_id = NEW.assignment_id
  FOR UPDATE;

  IF question_marks IS NULL THEN
    RAISE EXCEPTION 'Assignment question not found.';
  END IF;

  IF COALESCE(NEW.auto_score, 0) + COALESCE(NEW.manual_score, 0)
     > question_marks THEN
    RAISE EXCEPTION 'Combined marks cannot exceed the question marks.';
  END IF;

  RETURN NEW;
END;
$$;

-- Prevent reducing question marks below scores already awarded.
CREATE OR REPLACE FUNCTION public.validate_assignment_question_mark_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.assignment_submission_answers a
    WHERE a.question_id = NEW.id
      AND a.assignment_id = NEW.assignment_id
      AND COALESCE(a.auto_score, 0) + COALESCE(a.manual_score, 0) > NEW.marks
  ) THEN
    RAISE EXCEPTION 'Question marks cannot be reduced below marks already awarded.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_assignment_question_mark_change
ON public.assignment_questions;

CREATE TRIGGER validate_assignment_question_mark_change
BEFORE UPDATE OF marks
ON public.assignment_questions
FOR EACH ROW
EXECUTE FUNCTION public.validate_assignment_question_mark_change();



-- Apply combined automatic and manual mark validation.
DROP TRIGGER IF EXISTS validate_assignment_answer_marks
ON public.assignment_submission_answers;

CREATE TRIGGER validate_assignment_answer_marks
BEFORE INSERT OR UPDATE OF question_id, assignment_id, auto_score, manual_score
ON public.assignment_submission_answers
FOR EACH ROW
EXECUTE FUNCTION public.validate_assignment_answer_marks();

-- Keep the total marks of all questions within the subject maximum.
-- Lock the assignment row so simultaneous question additions are checked safely.
CREATE OR REPLACE FUNCTION public.validate_assignment_question_total_marks()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  assignment_class_subject_id uuid;
  subject_max_marks numeric;
  existing_question_marks numeric;
BEGIN
  SELECT class_subject_id
  INTO assignment_class_subject_id
  FROM public.assignments
  WHERE id = NEW.assignment_id
  FOR UPDATE;

  IF assignment_class_subject_id IS NULL THEN
    RAISE EXCEPTION 'Questions require an assignment linked to a class subject.';
  END IF;

  SELECT max_marks
  INTO subject_max_marks
  FROM public.class_subjects
  WHERE id = assignment_class_subject_id
    AND is_active = true;

  IF subject_max_marks IS NULL OR subject_max_marks <= 0 THEN
    RAISE EXCEPTION 'The assigned subject has no valid maximum marks.';
  END IF;

  SELECT COALESCE(SUM(marks), 0)
  INTO existing_question_marks
  FROM public.assignment_questions
  WHERE assignment_id = NEW.assignment_id
    AND (TG_OP = 'INSERT' OR id <> NEW.id);

  IF existing_question_marks + NEW.marks > subject_max_marks THEN
    RAISE EXCEPTION 'Total question marks cannot exceed the subject maximum of %.', subject_max_marks;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_assignment_question_total_marks
ON public.assignment_questions;

CREATE TRIGGER validate_assignment_question_total_marks
BEFORE INSERT OR UPDATE OF marks, assignment_id
ON public.assignment_questions
FOR EACH ROW
EXECUTE FUNCTION public.validate_assignment_question_total_marks();
