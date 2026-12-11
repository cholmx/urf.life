/*
  # Create site banner table

  1. Problem
     No way to put a short site-wide notice (a schedule change, a link
     to something time-sensitive) above the normal page content without
     editing a specific page's own code.

  2. New Tables
     - `site_banner_portal123`: single-row settings table, same pattern
       as `form_notification_settings_portal123`. The admin dashboard
       reads/writes it, and the public site reads it to decide whether
       to show a banner at the very top of every page.
       - `message`: the banner text. Empty means nothing to show.
       - `link_url` / `link_label`: both optional - a banner can be
         text-only.
       - `is_active`: the on/off switch. The public site hides the
         banner whenever this is false, regardless of whether message
         is set, so staff can prep text/a link ahead of time without it
         going live.

  3. Security
     - RLS enabled on `site_banner_portal123`.
     - Public (anon) gets SELECT only - the public site must read this
       with no login.
     - INSERT/UPDATE are authenticated-only, same as every
       admin-editable settings table added since the capital campaign
       tables. No DELETE policy: the single settings row is never
       deleted.
     - Explicit grants match the policies: SELECT to anon; SELECT,
       INSERT, UPDATE to authenticated and service_role.

  4. Notes
     - Seeds the single settings row so the admin UI always has one to
       update rather than needing insert-or-update logic.
     - Idempotent: IF NOT EXISTS / DROP POLICY IF EXISTS / seed guarded
       by NOT EXISTS, safe to re-run.
     - NOTIFY pgrst reloads the Data API schema cache so the frontend's
       banner query stops failing immediately.
*/

CREATE TABLE IF NOT EXISTS site_banner_portal123 (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message text NOT NULL DEFAULT '',
  link_url text,
  link_label text,
  is_active boolean NOT NULL DEFAULT false,
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE site_banner_portal123 ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view the site banner" ON site_banner_portal123;
CREATE POLICY "Anyone can view the site banner"
  ON site_banner_portal123 FOR SELECT
  TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated users can update the site banner" ON site_banner_portal123;
CREATE POLICY "Authenticated users can update the site banner"
  ON site_banner_portal123 FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Authenticated users can insert the site banner" ON site_banner_portal123;
CREATE POLICY "Authenticated users can insert the site banner"
  ON site_banner_portal123 FOR INSERT
  TO authenticated WITH CHECK (true);

GRANT SELECT ON site_banner_portal123 TO anon;
GRANT SELECT, INSERT, UPDATE ON site_banner_portal123 TO authenticated;
GRANT SELECT, INSERT, UPDATE ON site_banner_portal123 TO service_role;

-- Seed the single settings row so the admin UI always has one to update
-- rather than needing insert-or-update logic.
INSERT INTO site_banner_portal123 (message, is_active)
SELECT '', false
WHERE NOT EXISTS (SELECT 1 FROM site_banner_portal123);

NOTIFY pgrst, 'reload schema';
