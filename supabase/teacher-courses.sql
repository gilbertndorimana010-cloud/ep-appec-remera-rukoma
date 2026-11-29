ALTER TABLE public.courses
ADD COLUMN IF NOT EXISTS class_subject_id uuid;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.table_constraints
        WHERE constraint_schema = 'public'
          AND table_name = 'courses'
          AND constraint_name = 'courses_class_subject_id_fkey'
    ) THEN
        ALTER TABLE public.courses
        ADD CONSTRAINT courses_class_subject_id_fkey
        FOREIGN KEY (class_subject_id)
        REFERENCES public.class_subjects(id)
        ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_courses_class_subject_id
ON public.courses (class_subject_id);
