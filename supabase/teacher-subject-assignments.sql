CREATE TABLE IF NOT EXISTS public.teacher_subject_assignments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    teacher_id uuid NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
    class_subject_id uuid NOT NULL REFERENCES public.class_subjects(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT teacher_subject_assignments_unique
        UNIQUE (teacher_id, class_subject_id)
);

CREATE INDEX IF NOT EXISTS idx_teacher_subject_assignments_teacher
ON public.teacher_subject_assignments (teacher_id);

ALTER TABLE public.teacher_subject_assignments ENABLE ROW LEVEL SECURITY;
