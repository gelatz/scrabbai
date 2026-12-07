CREATE TABLE public.game_rooms (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code varchar(6) NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9]{6}$' AND code ~ '[A-Z]' AND code ~ '[0-9]'),
  host_uid integer NOT NULL REFERENCES public.userinfo("UID"),
  state text NOT NULL DEFAULT 'setup' CHECK (state IN ('setup','lobby','closed')),
  language text NOT NULL DEFAULT 'English' CHECK (language IN ('English','Filipino')),
  max_players integer NOT NULL DEFAULT 4 CHECK (max_players BETWEEN 2 AND 4),
  turn_seconds integer NOT NULL DEFAULT 60 CHECK (turn_seconds IN (0,30,60,120)),
  private_game boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now()+interval '1 hour'
);
CREATE UNIQUE INDEX game_rooms_one_draft_per_host ON public.game_rooms(host_uid) WHERE state='setup';
CREATE INDEX game_rooms_expiry ON public.game_rooms(expires_at);
CREATE TABLE public.game_room_members (
  room_id bigint NOT NULL REFERENCES public.game_rooms(id),
  user_uid integer NOT NULL REFERENCES public.userinfo("UID"),
  joined_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz,
  PRIMARY KEY(room_id,user_uid)
);
