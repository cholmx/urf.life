/*
  # Add per-week files to Class Pages

  1. Problem
     `class_downloads_portal123` only ever attached to a class page as
     a whole (shown on its main page) - no way to attach a file
     (worksheet, handout) to one specific week instead.

  2. Modified Tables
     - `class_downloads_portal123`: new optional column `week_id`
       (uuid, references `class_weeks_portal123`, ON DELETE CASCADE).
       A row with `week_id` null is a class-level download (shown on
       the class's main page, as before); a row with `week_id` set
       belongs to that one week (shown on that week's own page). Same
       table, same storage bucket, same RLS - just one more optional
       column, so every existing class-level download is completely
       unaffected.
     - CASCADE matches existing behavior: deleting a week deletes its
       own files along with it, the same way deleting a class page
       already cascades to its weeks and downloads.

  3. Security
     - No changes: RLS, policies, and grants are unchanged. The
       existing table-level grants on `class_downloads_portal123`
       already cover the new column (anon SELECT-only, authenticated
       full CRUD).

  4. Notes
     - Idempotent: ADD COLUMN IF NOT EXISTS, safe to re-run.
     - NOTIFY pgrst reloads the Data API schema cache so the new
       column is visible to the app immediately.
*/

ALTER TABLE class_downloads_portal123
  ADD COLUMN IF NOT EXISTS week_id uuid REFERENCES class_weeks_portal123(id) ON DELETE CASCADE;

NOTIFY pgrst, 'reload schema';
