ALTER TABLE public.assignments
  ADD COLUMN IF NOT EXISTS class_subject_id uuid REFERENCES public.class_subjects(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS teacher_id uuid REFERENCES public.teachers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS attachment_path text,
  ADD COLUMN IF NOT EXISTS attachment_name text,
  ADD COLUMN IF NOT EXISTS attachment_type text,
  ADD COLUMN IF NOT EXISTS attachment_size bigint;

ALTER TABLE public.assignment_submissions
  ADD COLUMN IF NOT EXISTS attachment_path text,
  ADD COLUMN IF NOT EXISTS attachment_name text,
  ADD COLUMN IF NOT EXISTS attachment_type text,
  ADD COLUMN IF NOT EXISTS attachment_size bigint;

CREATE INDEX IF NOT EXISTS idx_assignments_class_subject_id
  ON public.assignments(class_subject_id);

CREATE INDEX IF NOT EXISTS idx_assignments_teacher_id
  ON public.assignments(teacher_id);

CREATE INDEX IF NOT EXISTS idx_assignment_submissions_student_id
  ON public.assignment_submissions(student_id);

CREATE INDEX IF NOT EXISTS idx_assignment_submissions_assignment_id
  ON public.assignment_submissions(assignment_id);

CREATE OR REPLACE FUNCTION public.current_student_class_name()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT s.class_name
  FROM public.students s
  WHERE s.id = auth.uid()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.teacher_has_class_subject(p_class_subject_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.teacher_subject_assignments tsa
    JOIN public.class_subjects cs
      ON cs.id = tsa.class_subject_id
     AND cs.is_active = true
    JOIN public.teacher_classes tc
      ON tc.teacher_id = tsa.teacher_id
     AND tc.class_name = cs.class_name
    WHERE tsa.teacher_id = auth.uid()
      AND tsa.class_subject_id = p_class_subject_id
  );
$$;

CREATE OR REPLACE FUNCTION public.student_can_access_assignment(p_assignment_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.assignments a
    LEFT JOIN public.class_subjects cs
      ON cs.id = a.class_subject_id
    LEFT JOIN public.courses c
      ON c.id = a.course_id
    WHERE a.id = p_assignment_id
      AND (
        (a.class_subject_id IS NOT NULL AND cs.is_active = true)
        OR
        (a.class_subject_id IS NULL AND c.class_name IS NOT NULL)
      )
      AND COALESCE(cs.class_name, c.class_name) =
          public.current_student_class_name()
  );
$$;

CREATE OR REPLACE FUNCTION public.teacher_can_manage_assignment(p_assignment_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.assignments a
    WHERE a.id = p_assignment_id
      AND a.teacher_id = auth.uid()
      AND a.class_subject_id IS NOT NULL
      AND public.teacher_has_class_subject(a.class_subject_id)
  );
$$;

REVOKE ALL ON FUNCTION public.current_student_class_name() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.teacher_has_class_subject(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.student_can_access_assignment(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.teacher_can_manage_assignment(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.current_student_class_name() TO authenticated;
GRANT EXECUTE ON FUNCTION public.teacher_has_class_subject(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.student_can_access_assignment(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.teacher_can_manage_assignment(uuid) TO authenticated;

DO $$
DECLARE
  p record;
BEGIN
  FOR p IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('assignments', 'assignment_submissions')
  LOOP
    EXECUTE format(
      'DROP POLICY IF EXISTS %I ON %I.%I',
      p.policyname, p.schemaname, p.tablename
    );
  END LOOP;
END $$;

ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignment_submissions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.assignments FROM anon, authenticated;
REVOKE ALL ON TABLE public.assignment_submissions FROM anon, authenticated;

GRANT SELECT ON TABLE public.assignments TO authenticated;
GRANT SELECT ON TABLE public.assignment_submissions TO authenticated;

CREATE POLICY "Students view assignments for their own class"
ON public.assignments
FOR SELECT TO authenticated
USING (public.student_can_access_assignment(id));

CREATE POLICY "Teachers view their assigned homework"
ON public.assignments
FOR SELECT TO authenticated
USING (public.teacher_can_manage_assignment(id));

CREATE POLICY "Students view their own homework submissions"
ON public.assignment_submissions
FOR SELECT TO authenticated
USING (
  student_id = auth.uid()
  AND public.student_can_access_assignment(assignment_id)
);

CREATE OR REPLACE FUNCTION public.teacher_can_view_submission(
  p_assignment_id uuid,
  p_student_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.assignments a
    JOIN public.class_subjects cs
      ON cs.id = a.class_subject_id
     AND cs.is_active = true
    JOIN public.students s
      ON s.id = p_student_id
    WHERE a.id = p_assignment_id
      AND s.class_name = cs.class_name
      AND public.teacher_can_manage_assignment(a.id)
  );
$$;

REVOKE ALL ON FUNCTION public.teacher_can_view_submission(uuid, uuid)
  FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.teacher_can_view_submission(uuid, uuid)
  TO authenticated;

CREATE POLICY "Teachers view submissions for their assigned homework"
ON public.assignment_submissions
FOR SELECT TO authenticated
USING (
  public.teacher_can_view_submission(assignment_id, student_id)
);

INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'assignment-files',
  'assignment-files',
  false,
  26214400,
  ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain',
    'image/jpeg',
    'image/png'
  ]
)
ON CONFLICT (id) DO NOTHING;



