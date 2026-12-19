/*
# Make devotional bulk import atomic

1. Problem
- DevotionalBulkImport.jsx deletes every row in daily_devotionals_portal123,
  then inserts the freshly parsed batch, as two separate client-side calls.
  If the insert fails partway (one bad row, a dropped connection), the
  delete has already committed - the table is left permanently empty with
  no rollback and no client-side copy to restore from. The confirm dialog
  ("This will replace ALL existing devotionals... continue?") implies an
  atomic swap; the implementation wasn't one.

2. Fix
- replace_daily_devotionals(entries jsonb) does the delete and insert
  inside one plpgsql function body, which Postgres runs as a single
  transaction - if anything in it raises (a bad row, a constraint
  violation), the whole thing rolls back, including the delete. The old
  devotionals are never gone unless the new ones actually landed.

3. Also
- subtitle/response/prayer are read and written throughout this feature
  (DevotionalForm.jsx, DailyDevotionals.jsx, DevotionalList.jsx,
  devotionalParser.js) but no migration in this repo's history ever added
  them to this table - added here defensively with IF NOT EXISTS in case
  they only ever existed live (outside the recorded migration history)
  rather than genuinely missing.
- Found while fixing the above, not in the original audit:
  20260107172246_fix_all_admin_rls_policies.sql granted INSERT/UPDATE/
  DELETE on this table to `anon` as well as `authenticated` - meaning
  anyone, with no login at all, can currently insert, rewrite, or delete
  every devotional directly via the Data API. Restricting these to
  authenticated only, matching every other staff-managed content table.
*/

ALTER TABLE daily_devotionals_portal123 ADD COLUMN IF NOT EXISTS subtitle text DEFAULT '';
ALTER TABLE daily_devotionals_portal123 ADD COLUMN IF NOT EXISTS response text;
ALTER TABLE daily_devotionals_portal123 ADD COLUMN IF NOT EXISTS prayer text;

DROP POLICY IF EXISTS "Anyone can insert daily devotionals" ON daily_devotionals_portal123;
CREATE POLICY "Authenticated users can insert daily devotionals"
  ON daily_devotionals_portal123 FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can update daily devotionals" ON daily_devotionals_portal123;
CREATE POLICY "Authenticated users can update daily devotionals"
  ON daily_devotionals_portal123 FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can delete daily devotionals" ON daily_devotionals_portal123;
CREATE POLICY "Authenticated users can delete daily devotionals"
  ON daily_devotionals_portal123 FOR DELETE
  TO authenticated
  USING (true);

REVOKE INSERT, UPDATE, DELETE ON TABLE daily_devotionals_portal123 FROM anon;

CREATE OR REPLACE FUNCTION public.replace_daily_devotionals(entries jsonb)
RETURNS int
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  inserted_count int;
BEGIN
  IF jsonb_array_length(entries) = 0 THEN
    RAISE EXCEPTION 'No devotionals to import.';
  END IF;

  DELETE FROM daily_devotionals_portal123;

  INSERT INTO daily_devotionals_portal123 (
    devotional_date, title, subtitle, scripture_reference, content, response, prayer
  )
  SELECT
    (e->>'devotional_date')::date,
    e->>'title',
    e->>'subtitle',
    e->>'scripture_reference',
    e->>'content',
    e->>'response',
    e->>'prayer'
  FROM jsonb_array_elements(entries) AS e;

  GET DIAGNOSTICS inserted_count = ROW_COUNT;
  RETURN inserted_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.replace_daily_devotionals(jsonb) TO authenticated;
