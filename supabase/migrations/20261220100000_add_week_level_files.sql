/*
# Add per-week files to Class Pages

## Problem
class_downloads_portal123 only ever attached to a class page as a
whole (shown on its main page) - no way to attach a file (worksheet,
handout) to one specific week instead.

## What this does
Adds a nullable week_id to class_downloads_portal123, referencing
class_weeks_portal123. A row with week_id null is a class-level
download (shown on the class's main page, as before); a row with
week_id set belongs to that one week (shown on that week's own page).
Same table, same storage bucket, same RLS - just one more optional
column, so every existing class-level download is completely
unaffected.

ON DELETE CASCADE - deleting a week deletes its own files along with
it, the same way deleting a class page already cascades to its weeks
and downloads.
*/

ALTER TABLE class_downloads_portal123
  ADD COLUMN IF NOT EXISTS week_id uuid REFERENCES class_weeks_portal123(id) ON DELETE CASCADE;

NOTIFY pgrst, 'reload schema';
