/*
  # Let each Slide Maker background carry its own accent colors

  ## Problem
  The 12 color-block slide layouts (Inset, Ribbon, Bold, Bento, Swiss,
  Stripe, Studio, Mega, Calm, Split, Editorial, Statement) need a third
  color beyond background/text for their bars, panels, and stripes, but
  staff had no way to choose it - it was a hardcoded hash/lookup table in
  templateRenderers.js, the same role text_colors already plays for
  choosing a readable text color per background, just with no staff
  control at all.

  ## What this does
  Adds `accent_colors` to staff_slide_background_colors_portal123 - the
  exact same jsonb {name, hex}[] shape as the existing text_colors
  column, editable from the Palette tab the same way. Empty by default
  (existing rows are unaffected); the automatic generator and the
  color-block layouts fall back to the old hash-based pick whenever a
  background's own accent_colors list is empty, so nothing breaks before
  staff set any.

  ## Columns
  - `accent_colors`: JSON list of {name, hex} accent colors staff have
    chosen for this background, picked from at render time the same way
    a text color is.
*/

ALTER TABLE staff_slide_background_colors_portal123
  ADD COLUMN IF NOT EXISTS accent_colors jsonb NOT NULL DEFAULT '[]'::jsonb;

NOTIFY pgrst, 'reload schema';
