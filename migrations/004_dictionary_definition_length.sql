-- Preserve full definitions from the supplied Webster workbook (longest: 17,626 characters).
ALTER TABLE public.dictionary_words DROP CONSTRAINT dictionary_words_definition_check;
ALTER TABLE public.dictionary_words ADD CONSTRAINT dictionary_words_definition_check CHECK (char_length(definition)<=20000);
