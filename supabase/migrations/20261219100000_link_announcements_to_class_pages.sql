/*
# Link a Class announcement to a Class Page

## Problem
No way to connect a registration-style "Class" announcement (the
existing Classes page's Register Here / Add to Calendar cards) to one
of the new multi-week Class Pages - staff want both to show on the
same class card.

## What this does
Adds a nullable class_page_id column to staff_announcements_portal123,
referencing class_pages_portal123. Set from a new dropdown in the
Communication Organizer's announcement form (shown only for the
"Class" type), read by the public Classes page to show a "View Class
Content" link alongside its existing Register Here / Add to Calendar
buttons whenever one is set.

ON DELETE SET NULL - deleting the linked Class Page just removes the
link from the announcement, not the announcement itself.
*/

ALTER TABLE staff_announcements_portal123
  ADD COLUMN IF NOT EXISTS class_page_id uuid REFERENCES class_pages_portal123(id) ON DELETE SET NULL;

NOTIFY pgrst, 'reload schema';
