/*
# Fix staff_generated_scripts_portal123 RLS - two real bugs, not one

1. Problem A (cross-staff visibility)
- RLS on this table was left at `auth.uid() = user_id` on purpose when
  staff_announcements_portal123 got the equivalent fix
  (20261113180000_open_staff_announcements_to_all_staff.sql), because of
  its `UNIQUE (type, week_date, user_id)` constraint - opening RLS without
  addressing that constraint would let multiple staff members' own rows
  for the same week coexist, where the app expects exactly one shared
  script per week. This migration resolves that by changing the
  constraint to `UNIQUE (type, week_date)` (deduping any existing rows
  first) and then opening RLS the same way staff_announcements was opened.

2. Problem B (public page never actually worked) - found during this audit
- src/pages/Announcements.jsx is a fully public, unauthenticated page that
  reads `staff_generated_scripts_portal123` (type='happenings') to show
  the staff-written "Weekly Note". The SELECT policy was `TO authenticated`
  only - anon has never had any grant on this table at all. Every visitor
  to the public Announcements page has always gotten zero rows back from
  this query regardless of whether a note was written, with no error
  (RLS just filters silently). This fixes that by granting anon SELECT
  too - content here is a staff-written note meant for public display,
  not sensitive data.

3. Fix
- Dedupe: for any (type, week_date) with more than one row (possible if
  more than one staff member saved a script for the same week under the
  old per-user constraint), keep only the most recently updated row.
- Replace UNIQUE (type, week_date, user_id) with UNIQUE (type, week_date).
- Replace all four `auth.uid() = user_id` policies: SELECT opens to
  `anon, authenticated` with USING (true); INSERT/UPDATE/DELETE open to
  `authenticated` with true, matching every other shared admin table in
  this schema.
- The app's two save call sites (HappeningsTab.tsx, StageTab.tsx) use
  `.upsert(..., { onConflict: 'type,week_date,user_id' })` - updated in
  the same commit as this migration to `'type,week_date'` to match the
  new constraint.
*/

-- Keep only the most-recently-updated row per (type, week_date); ties
-- broken by id so the delete is deterministic.
DELETE FROM public.staff_generated_scripts_portal123 a
USING public.staff_generated_scripts_portal123 b
WHERE a.type = b.type
  AND a.week_date = b.week_date
  AND (a.updated_at, a.id) < (b.updated_at, b.id);

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.staff_generated_scripts_portal123'::regclass
      AND contype = 'u'
  LOOP
    EXECUTE format('ALTER TABLE public.staff_generated_scripts_portal123 DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE public.staff_generated_scripts_portal123
  ADD CONSTRAINT staff_generated_scripts_portal123_type_week_date_key UNIQUE (type, week_date);

DROP POLICY IF EXISTS "Authenticated users can view staff generated scripts" ON public.staff_generated_scripts_portal123;
CREATE POLICY "Anyone can view staff generated scripts"
  ON public.staff_generated_scripts_portal123 FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Authenticated users can insert staff generated scripts" ON public.staff_generated_scripts_portal123;
CREATE POLICY "Authenticated users can insert staff generated scripts"
  ON public.staff_generated_scripts_portal123 FOR INSERT
  TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated users can update staff generated scripts" ON public.staff_generated_scripts_portal123;
CREATE POLICY "Authenticated users can update staff generated scripts"
  ON public.staff_generated_scripts_portal123 FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated users can delete staff generated scripts" ON public.staff_generated_scripts_portal123;
CREATE POLICY "Authenticated users can delete staff generated scripts"
  ON public.staff_generated_scripts_portal123 FOR DELETE
  TO authenticated USING (true);

NOTIFY pgrst, 'reload schema';
