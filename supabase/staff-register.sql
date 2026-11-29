CREATE TABLE IF NOT EXISTS public.staff_members (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    staff_code text NOT NULL,
    full_name text NOT NULL,
    gender text NOT NULL CHECK (gender IN ('Male', 'Female')),
    category text NOT NULL CHECK (category IN ('Teacher', 'Administrative')),
    qualification text NOT NULL,
    periods_per_week integer NOT NULL DEFAULT 0 CHECK (periods_per_week >= 0),
    academic_year text NOT NULL,
    teacher_id uuid NULL REFERENCES public.teachers(id) ON DELETE SET NULL,
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT staff_members_staff_year_unique UNIQUE (staff_code, academic_year),
    CONSTRAINT staff_members_teacher_unique UNIQUE (teacher_id)
);

CREATE INDEX IF NOT EXISTS idx_staff_members_full_name
ON public.staff_members (full_name);

CREATE INDEX IF NOT EXISTS idx_staff_members_academic_year
ON public.staff_members (academic_year);

ALTER TABLE public.staff_members ENABLE ROW LEVEL SECURITY;
