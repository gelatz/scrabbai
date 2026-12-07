CREATE TABLE public.dictionary_words (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  word text NOT NULL CHECK (word=upper(word) AND char_length(word) BETWEEN 1 AND 32),
  language text NOT NULL CHECK (language IN ('English','Filipino')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  definition text NOT NULL DEFAULT '' CHECK (char_length(definition)<=2000),
  created_by integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE UNIQUE INDEX dictionary_words_language_unique ON public.dictionary_words (word,language) WHERE deleted_at IS NULL;
CREATE INDEX dictionary_words_language_status ON public.dictionary_words (language,status,word) WHERE deleted_at IS NULL;
CREATE TABLE public.scrabbai_dictionary_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_uid integer NOT NULL,
  word_id integer,
  action text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
