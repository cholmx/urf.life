/*
  # Link a Class announcement to a Class Page

  1. Problem
     No way to connect a registration-style "Class" announcement (the
     existing Classes page's Register Here / Add to Calendar cards) to
     one of the new multi-week Class Pages - staff want both to show on
     the same class card.

  2. Modified Tables
     - `staff_announcements_portal123`: new nullable column
       `class_page_id` (uuid, references `class_pages_portal123`,
       ON DELETE SET NULL). Set from a dropdown in the Communication
       Organizer's announcement form (shown only for the "Class" type),
       read by the public Classes page to show a "View Class Content"
       link alongside its existing Register Here / Add to Calendar
       buttons whenever one is set.
     - ON DELETE SET NULL: deleting the linked Class Page just removes
       the link from the announcement, not the announcement itself.

  3. Security
     - No changes: RLS, policies, and grants on
       `staff_announcements_portal123` are unchanged; the existing
       table-level grants already cover the new column.

  4. Notes
     - Idempotent: ADD COLUMN IF NOT EXISTS, safe to re-run.
     - NOTIFY pgrst reloads the Data API schema cache so the new
       column is visible to the app immediately.
*/

ALTER TABLE staff_announcements_portal123
  ADD COLUMN IF NOT EXISTS class_page_id uuid REFERENCES class_pages_portal123(id) ON DELETE SET NULL;

NOTIFY pgrst, 'reload schema';
