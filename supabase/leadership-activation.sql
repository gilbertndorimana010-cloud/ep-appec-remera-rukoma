CREATE TABLE IF NOT EXISTS public.leadership_activation_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_member_id uuid NOT NULL REFERENCES public.staff_members(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS leadership_activation_tokens_staff_idx
ON public.leadership_activation_tokens(staff_member_id);

ALTER TABLE public.leadership_activation_tokens ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.leadership_activation_tokens FROM anon, authenticated;
GRANT ALL ON public.leadership_activation_tokens TO service_role;
