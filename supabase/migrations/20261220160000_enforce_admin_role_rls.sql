/*
# Enforce the staff/admin split at the database level, not just in the UI

1. Problem
- src/pages/Admin.jsx's STAFF_ALLOWED_TABS only controls which nav items
  and tabs a `staff`-role login sees - it's a client-side convenience, not
  a security boundary. Every table behind an admin-only tab (Sermons,
  Resources, Ministries, Staff Contacts, Featured Buttons, Site Banner,
  Class Pages, Growth Campaign content, Comments) has RLS write policies
  that are blanket `TO authenticated ... WITH CHECK (true)` - any staff
  login, not just admin, has always had the same DB-level write access as
  an admin to every one of these tables by calling Supabase directly,
  bypassing the React UI entirely.
- (staff_users_portal123 itself was already correctly locked to one
  hardcoded admin email at the DB level - this migration doesn't touch
  that table.)
- Archive (shares staff_announcements_portal123 with the staff-allowed
  Happenings tab) isn't addressed here - that table has to stay writable
  by `staff` for Happenings to work, so "Archive is admin-only" is a UI
  distinction only, not independently enforceable at this table's level.

2. Fix
- Add an is_admin() helper checking staff_users_portal123.role = 'admin'
  for the calling user's own JWT email (same lookup shape already used by
  staff_users_portal123's own policies).
- For every admin-only table's INSERT/UPDATE/DELETE policies (previously
  `WITH CHECK (true)` for any authenticated user), require is_admin() too.
  Policies are looked up and dropped dynamically by table rather than by
  guessed name, and scoped to authenticated-only policies so the one
  anon-facing policy in this list (campaign_comments' public "Anyone can
  submit comments" INSERT, fixed separately this session) is left alone.
- SELECT policies are untouched everywhere - staff keep full read access,
  this only restricts writes.
*/

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM staff_users_portal123
    WHERE email = (auth.jwt() ->> 'email')
      AND role = 'admin'
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

DO $$
DECLARE
  t text;
  pol record;
  admin_only_tables text[] := ARRAY[
    'sermons_portal123', 'sermon_series_portal123',
    'resources_portal123', 'resource_categories_portal123',
    'ministries_portal123', 'ministry_features_portal123',
    'staff_contacts_portal123',
    'featured_buttons_portal123',
    'site_banner_portal123',
    'class_pages_portal123', 'class_weeks_portal123', 'class_downloads_portal123',
    'campaign_vision', 'campaign_faqs', 'campaign_updates'
  ];
BEGIN
  FOREACH t IN ARRAY admin_only_tables LOOP
    FOR pol IN
      SELECT policyname, cmd FROM pg_policies
      WHERE schemaname = 'public' AND tablename = t
        AND cmd IN ('INSERT', 'UPDATE', 'DELETE')
        AND roles = ARRAY['authenticated']::name[]
    LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', pol.policyname, t);
    END LOOP;

    EXECUTE format(
      'CREATE POLICY "Admins can insert" ON public.%I FOR INSERT TO authenticated WITH CHECK (public.is_admin())', t
    );
    EXECUTE format(
      'CREATE POLICY "Admins can update" ON public.%I FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())', t
    );
    EXECUTE format(
      'CREATE POLICY "Admins can delete" ON public.%I FOR DELETE TO authenticated USING (public.is_admin())', t
    );
  END LOOP;
END $$;

-- campaign_comments handled separately: its anon INSERT policy ("Anyone
-- can submit comments") must stay untouched. Only its authenticated-only
-- UPDATE/DELETE (admin moderation) need the is_admin() check.
DROP POLICY IF EXISTS "Admins can update comments" ON public.campaign_comments;
CREATE POLICY "Admins can update comments"
  ON public.campaign_comments FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete comments" ON public.campaign_comments;
CREATE POLICY "Admins can delete comments"
  ON public.campaign_comments FOR DELETE
  TO authenticated USING (public.is_admin());

NOTIFY pgrst, 'reload schema';
