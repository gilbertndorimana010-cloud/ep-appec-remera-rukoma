CREATE TABLE IF NOT EXISTS public.academic_years (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  is_current boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.academic_terms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academic_year_id uuid NOT NULL REFERENCES public.academic_years(id) ON DELETE RESTRICT,
  term_number integer NOT NULL CHECK (term_number BETWEEN 1 AND 3),
  term_name text NOT NULL,
  start_date date,
  end_date date,
  is_active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (academic_year_id, term_number)
);

CREATE TABLE IF NOT EXISTS public.class_subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_name text NOT NULL CHECK (class_name IN (
    'P1A','P1B','P2A','P2B','P3A','P3B','P4A','P4B',
    'P5A','P5B','P5C','P6A','P6B','P6C'
  )),
  subject_name text NOT NULL CHECK (subject_name IN (
    'Mathematics','Kinyarwanda','English','SET','Social Studies','French'
  )),
  max_marks numeric(7,2) NOT NULL DEFAULT 100 CHECK (max_marks > 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (class_name, subject_name)
);

CREATE TABLE IF NOT EXISTS public.academic_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  term_id uuid NOT NULL REFERENCES public.academic_terms(id) ON DELETE RESTRICT,
  class_name text NOT NULL CHECK (class_name IN (
    'P1A','P1B','P2A','P2B','P3A','P3B','P4A','P4B',
    'P5A','P5B','P5C','P6A','P6B','P6C'
  )),
  assessment_type text NOT NULL CHECK (assessment_type IN ('midterm','endterm')),
  assessment_date date,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','submitted','approved','published')),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (term_id, class_name, assessment_type)
);

CREATE TABLE IF NOT EXISTS public.academic_marks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id uuid NOT NULL REFERENCES public.academic_assessments(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.class_subjects(id) ON DELETE RESTRICT,
  marks_obtained numeric(7,2) NOT NULL CHECK (marks_obtained >= 0),
  max_marks numeric(7,2) NOT NULL CHECK (max_marks > 0),
  teacher_remark text,
  entered_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (assessment_id, student_id, subject_id),
  CHECK (marks_obtained <= max_marks)
);

CREATE TABLE IF NOT EXISTS public.academic_bulletins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id uuid NOT NULL REFERENCES public.academic_assessments(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  conduct text,
  class_teacher_comment text,
  headteacher_comment text,
  parent_comment text,
  class_teacher_name text,
  headteacher_name text,
  publication_status text NOT NULL DEFAULT 'draft'
    CHECK (publication_status IN ('draft','published')),
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (assessment_id, student_id)
);

CREATE TABLE IF NOT EXISTS public.school_attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attendance_date date NOT NULL,
  class_name text NOT NULL CHECK (class_name IN (
    'P1A','P1B','P2A','P2B','P3A','P3B','P4A','P4B',
    'P5A','P5B','P5C','P6A','P6B','P6C'
  )),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('present','absent','late','excused')),
  remark text,
  recorded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (attendance_date, student_id)
);

CREATE TABLE IF NOT EXISTS public.school_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  log_date date NOT NULL DEFAULT CURRENT_DATE,
  category text NOT NULL CHECK (category IN (
    'daily','academic','attendance','discipline','administration'
  )),
  class_name text,
  person_name text,
  title text NOT NULL,
  details text NOT NULL,
  confidentiality text NOT NULL DEFAULT 'normal'
    CHECK (confidentiality IN ('normal','restricted')),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS academic_assessments_class_term_idx
  ON public.academic_assessments(class_name, term_id, assessment_type);

CREATE INDEX IF NOT EXISTS academic_marks_assessment_student_idx
  ON public.academic_marks(assessment_id, student_id);

CREATE INDEX IF NOT EXISTS academic_bulletins_student_status_idx
  ON public.academic_bulletins(student_id, publication_status);

CREATE INDEX IF NOT EXISTS school_attendance_class_date_idx
  ON public.school_attendance(class_name, attendance_date);

CREATE INDEX IF NOT EXISTS school_logs_date_category_idx
  ON public.school_logs(log_date, category);

ALTER TABLE public.academic_years ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_terms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_marks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_bulletins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_logs ENABLE ROW LEVEL SECURITY;

WITH classes(class_name) AS (
  VALUES
    ('P1A'),('P1B'),('P2A'),('P2B'),('P3A'),('P3B'),('P4A'),
    ('P4B'),('P5A'),('P5B'),('P5C'),('P6A'),('P6B'),('P6C')
),
subjects(subject_name) AS (
  VALUES
    ('Mathematics'),('Kinyarwanda'),('English'),
    ('SET'),('Social Studies'),('French')
)
INSERT INTO public.class_subjects (class_name, subject_name, max_marks)
SELECT classes.class_name, subjects.subject_name, 100
FROM classes CROSS JOIN subjects
ON CONFLICT (class_name, subject_name) DO NOTHING;
