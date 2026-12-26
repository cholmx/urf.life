/*
# Site banner: more text, start date, end date

1. Summary
Brings the banner's options in line with the urfellowship.com notification
bar: an optional longer "more text" (a small Markdown subset - bold, italic,
## headings, - lists, [links](url)) that opens underneath the bar from an
arrow, and optional start/end dates so a banner can be scheduled instead of
needing someone to switch it on and off by hand.

2. Modified Tables
- `site_banner_portal123`: adds three nullable columns:
  - `details` (text): the "more text". Null/empty means no arrow on the bar.
  - `start_date` (date): first day the banner may show (optional).
  - `end_date` (date): last day the banner may show (optional).

3. Security
- No changes. RLS and existing grants on `site_banner_portal123` are
  untouched; the new columns inherit the table's existing privileges.

4. Notes
- Dates only narrow visibility: when set, the public site shows the banner
  from start_date through end_date inclusive, and `is_active` still has to
  be on. Dates never force a banner on.
- Idempotent (`ADD COLUMN IF NOT EXISTS`); safe to re-run.
*/

ALTER TABLE site_banner_portal123 ADD COLUMN IF NOT EXISTS details text;
ALTER TABLE site_banner_portal123 ADD COLUMN IF NOT EXISTS start_date date;
ALTER TABLE site_banner_portal123 ADD COLUMN IF NOT EXISTS end_date date;

NOTIFY pgrst, 'reload schema';
