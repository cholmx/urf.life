/*
# Site banner: more text, start date, end date

## What this does
Brings the banner's options in line with the urfellowship.com notification
bar: an optional longer "more text" (a small Markdown subset - bold, italic,
## headings, - lists, [links](url)) that opens underneath the bar from an
arrow, and optional start/end dates so a banner can be scheduled instead of
needing someone to switch it on and off by hand.

## Columns
- details: the "more text". Null/empty means no arrow on the bar.
- start_date / end_date: both optional. When set, the public site only
  shows the banner from start_date through end_date inclusive (is_active
  still has to be on - dates narrow it, they never force it on).
*/

ALTER TABLE site_banner_portal123 ADD COLUMN IF NOT EXISTS details text;
ALTER TABLE site_banner_portal123 ADD COLUMN IF NOT EXISTS start_date date;
ALTER TABLE site_banner_portal123 ADD COLUMN IF NOT EXISTS end_date date;

NOTIFY pgrst, 'reload schema';
