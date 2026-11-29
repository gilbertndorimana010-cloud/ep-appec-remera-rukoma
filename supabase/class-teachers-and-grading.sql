CREATE TABLE IF NOT EXISTS public.class_teacher_assignments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_name text NOT NULL CHECK (class_name IN (
        'P1A','P1B','P2A','P2B','P3A','P3B','P4A',
        'P4B','P5A','P5B','P5C','P6A','P6B','P6C'
    )),
    teacher_id uuid NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
    academic_year text NOT NULL DEFAULT '2026/2027',
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (class_name, academic_year)
);

CREATE TABLE IF NOT EXISTS public.academic_grading_scales (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    academic_year text NOT NULL,
    min_percentage numeric(5,2) NOT NULL CHECK (min_percentage >= 0 AND min_percentage <= 100),
    max_percentage numeric(5,2) NOT NULL CHECK (max_percentage >= 0 AND max_percentage <= 100),
    grade text NOT NULL,
    remark text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (min_percentage <= max_percentage),
    UNIQUE (academic_year, grade)
);

ALTER TABLE public.class_teacher_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_grading_scales ENABLE ROW LEVEL SECURITY;
