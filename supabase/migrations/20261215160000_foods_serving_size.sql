-- A food's usual serving ("1 bowl", "1 piece") and its weight, so members can log by serving as well as grams.
ALTER TABLE public.foods
  ADD COLUMN serving_label text CHECK (serving_label IS NULL OR char_length(btrim(serving_label)) BETWEEN 1 AND 40),
  ADD COLUMN serving_g numeric CHECK (serving_g IS NULL OR (serving_g > 0 AND serving_g <= 3000));
