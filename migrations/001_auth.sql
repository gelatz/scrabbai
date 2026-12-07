-- Preserve the existing userinfo columns and quoted UID primary key.
LOCK TABLE public.userinfo IN ACCESS EXCLUSIVE MODE;
CREATE SEQUENCE IF NOT EXISTS public.userinfo_uid_seq OWNED BY public.userinfo."UID";
SELECT setval('public.userinfo_uid_seq', GREATEST(COALESCE((SELECT MAX("UID") FROM public.userinfo), 0) + 1, 1), false);
ALTER TABLE public.userinfo ALTER COLUMN "UID" SET DEFAULT nextval('public.userinfo_uid_seq');
CREATE UNIQUE INDEX IF NOT EXISTS userinfo_username_unique ON public.userinfo (lower(username));
CREATE TABLE IF NOT EXISTS public.scrabbai_sessions (
  sid varchar PRIMARY KEY,
  sess json NOT NULL,
  expire timestamp(6) NOT NULL
);
CREATE INDEX IF NOT EXISTS scrabbai_sessions_expire ON public.scrabbai_sessions (expire);
