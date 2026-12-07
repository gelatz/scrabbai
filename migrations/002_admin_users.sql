ALTER TABLE public.userinfo ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active';
ALTER TABLE public.userinfo ADD CONSTRAINT userinfo_status_check CHECK (status IN ('active', 'suspended'));
-- Leave existing registration dates unknown instead of inventing a backfill date.
ALTER TABLE public.userinfo ADD COLUMN IF NOT EXISTS registered_at timestamptz;
ALTER TABLE public.userinfo ALTER COLUMN registered_at SET DEFAULT now();
ALTER TABLE public.userinfo ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE TABLE public.scrabbai_admin_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_uid integer NOT NULL,
  target_uid integer NOT NULL,
  action text NOT NULL,
  changed_fields jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
