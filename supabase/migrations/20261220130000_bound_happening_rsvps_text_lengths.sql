/*
# Bound the length of anonymous happening RSVP submissions

1. Problem
- happening_rsvps_portal123 accepts anonymous INSERT (for any published,
  open happening) but was missed by the earlier pass
  (20261112015338_bound_public_submission_text_lengths.sql) that bounded
  every other anon-writable table's free-text columns. A scripted caller
  can POST directly to the Data API with arbitrarily large name/email/
  phone/notes values, bypassing the form's own maxLength attributes.

2. Fix
- Same pattern as the earlier migration: a NOT VALID CHECK constraint so
  existing rows are untouched and only new inserts are bounded, with
  limits far above any legitimate RSVP.
*/

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'happening_rsvps_portal123_text_len') THEN
    ALTER TABLE public.happening_rsvps_portal123
      ADD CONSTRAINT happening_rsvps_portal123_text_len CHECK (
        coalesce(length(name), 0) <= 200
        AND coalesce(length(email), 0) <= 320
        AND coalesce(length(phone), 0) <= 50
        AND coalesce(length(notes), 0) <= 2000
      ) NOT VALID;
  END IF;
END $$;
