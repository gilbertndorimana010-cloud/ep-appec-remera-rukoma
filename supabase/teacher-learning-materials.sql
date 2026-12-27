-- Teacher-owned, class/subject-scoped PDF library. Storage bucket reb-pupil-books must remain PRIVATE.
create table if not exists public.teacher_learning_materials (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  class_subject_id uuid not null references public.class_subjects(id) on delete restrict,
  class_name text not null,
  subject_name text not null,
  title text not null check (char_length(title) between 1 and 200),
  description text,
  material_type text not null check (material_type in ('Book','Notes','Exercise','Revision')),
  file_path text not null unique,
  file_name text not null,
  file_size bigint not null check (file_size > 0 and file_size <= 104857600),
  created_at timestamptz not null default now()
);
create index if not exists teacher_learning_materials_class_subject_idx on public.teacher_learning_materials(class_name, class_subject_id, created_at desc);
create index if not exists teacher_learning_materials_teacher_idx on public.teacher_learning_materials(teacher_id, created_at desc);
alter table public.teacher_learning_materials enable row level security;
-- Reads and writes are performed by authenticated server routes using the service key after authorization checks.
revoke all on public.teacher_learning_materials from anon, authenticated;

GRANT ALL ON public.teacher_learning_materials TO service_role;
