/*
# Create form notification settings table

## Problem
Contact, Join Realm, and Table Group notifications always went to one
hardcoded address (info@urfellowship.com) baked into send-form-email -
no way to add a second recipient, or change it, without editing code.

## What this does
A single-row settings table, same pattern as
facility_rental_settings_portal123: no anon access (this isn't a public
form - send-form-email reads it with the service role key, bypassing
RLS entirely), and notification_email holds a comma-separated list so
the admin UI stays a single text input - send-form-email splits on ","
and sends to every address, same as send-rental-email already does for
rentals.

## Tables and columns
- `form_notification_settings_portal123`
  - `id`: Unique settings row identifier.
  - `notification_email`: Comma-separated list of notification recipients.
  - `updated_at`: Last change timestamp.

## Security
- Enables row-level security on the new table.
- Grants signed-in staff SELECT, INSERT, and UPDATE access.
- Grants the email function's service role SELECT, INSERT, and UPDATE
  access so the notification sender can read the recipient list.
- Adds separate authenticated-only view, update, and insert policies.

## Important notes
1. One shared settings row covers all three form types, matching how
   they currently route to the same recipients.
2. The migration seeds the single row so the admin UI can always update
   rather than insert.
*/

CREATE TABLE IF NOT EXISTS form_notification_settings_portal123 (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_email text NOT NULL DEFAULT 'info@urfellowship.com',
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE form_notification_settings_portal123 ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view form notification settings" ON form_notification_settings_portal123;
CREATE POLICY "Authenticated users can view form notification settings"
  ON form_notification_settings_portal123 FOR SELECT
  TO authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated users can update form notification settings" ON form_notification_settings_portal123;
CREATE POLICY "Authenticated users can update form notification settings"
  ON form_notification_settings_portal123 FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Authenticated users can insert form notification settings" ON form_notification_settings_portal123;
CREATE POLICY "Authenticated users can insert form notification settings"
  ON form_notification_settings_portal123 FOR INSERT
  TO authenticated WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE ON form_notification_settings_portal123 TO authenticated;
GRANT SELECT, INSERT, UPDATE ON form_notification_settings_portal123 TO service_role;

-- Seed the single settings row so the admin UI always has one to update
-- rather than needing insert-or-update logic.
INSERT INTO form_notification_settings_portal123 (notification_email)
SELECT 'info@urfellowship.com'
WHERE NOT EXISTS (SELECT 1 FROM form_notification_settings_portal123);