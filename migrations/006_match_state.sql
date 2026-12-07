ALTER TABLE public.game_rooms ADD COLUMN game_state jsonb;
ALTER TABLE public.game_rooms ADD CONSTRAINT game_rooms_match_object CHECK (game_state IS NULL OR jsonb_typeof(game_state)='object');
