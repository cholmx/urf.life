/*
  # Let each Slide Maker background carry its own accent colors

  1. Problem
     The 12 color-block slide layouts (Inset, Ribbon, Bold, Bento, Swiss,
     Stripe, Studio, Mega, Calm, Split, Editorial, Statement) need a third
     color beyond background/text for their bars, panels, and stripes, but
     staff had no way to choose it - it was a hardcoded lookup in the
     slide renderer, the same role text_colors already plays for picking
     a readable text color per background, just with no staff control.

  2. Modified Tables
     - `staff_slide_background_colors_portal123`: new column
       `accent_colors` (jsonb, NOT NULL, DEFAULT '[]') - a list of
       {name, hex} accent colors staff have chosen for this background,
       picked from at render time the same way a text color is.

  3. Security
     - No changes: RLS, policies, and grants are unchanged. The existing
       authenticated-only table privileges already cover the new column
       (table-level grants), so no new GRANT is needed.

  4. Notes
     - Idempotent: ADD COLUMN IF NOT EXISTS, safe to re-run.
     - Empty by default: existing rows are unaffected, and the slide
       renderer falls back to its previous built-in accent pick whenever
       a background's own list is empty, so nothing breaks before staff
       set any.
     - NOTIFY pgrst reloads the Data API schema cache so the new column
       is visible to PostgREST immediately.
*/

ALTER TABLE staff_slide_background_colors_portal123
  ADD COLUMN IF NOT EXISTS accent_colors jsonb NOT NULL DEFAULT '[]'::jsonb;

NOTIFY pgrst, 'reload schema';
