/*
# Create Class Pages tables and storage bucket

## Problem
No way to publish a multi-week class as its own mini-site - a main
page listing each week, a page per week's content, a staff-chosen
address, downloadable curriculum files, and a way to keep a class
unlisted without making its link stop working.

## What this does
Three new tables:
- class_pages_portal123: one row per class. title, slug (the staff-
  chosen address - /classes/:slug), description, is_visible.
- class_weeks_portal123: one row per week of a class. week_number,
  title, content (plain text, rendered the same newline-to-HTML +
  sanitizeHtml way flyer/update text is elsewhere in this app).
  Unique per (class_page_id, week_number) so the week's own address
  (/classes/:slug/:weekNumber) is never ambiguous.
- class_downloads_portal123: one row per downloadable file (curriculum
  PDFs, etc.) shown on the class's main page. label, file_url,
  display_order.

Plus a public storage bucket (class-downloads) for the actual files,
same INSERT INTO storage.buckets + storage.objects policy pattern the
Slide Maker's own buckets already use.

## is_visible is "unlisted", not "access-controlled"
is_visible only controls whether a class is surfaced somewhere
discoverable (a future classes index, a quick link, etc.) - it does
NOT gate the page itself. Anyone with the direct /classes/:slug link
can always open it, hidden or not, so SELECT policies below are not
conditioned on is_visible at all. The public pages are expected to
filter/list by is_visible themselves wherever a directory of classes
gets built later; this migration only guarantees the direct link
always works.

## Security
Enable RLS on all three tables. SELECT is open to anon and
authenticated (same unconditional-read reasoning as above).
INSERT/UPDATE/DELETE are authenticated-only, matching every other
staff-editable content table added this project.
*/

CREATE TABLE IF NOT EXISTS class_pages_portal123 (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  is_visible boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS class_weeks_portal123 (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_page_id uuid NOT NULL REFERENCES class_pages_portal123(id) ON DELETE CASCADE,
  week_number integer NOT NULL,
  title text NOT NULL,
  content text NOT NULL DEFAULT '',
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE (class_page_id, week_number)
);

CREATE TABLE IF NOT EXISTS class_downloads_portal123 (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_page_id uuid NOT NULL REFERENCES class_pages_portal123(id) ON DELETE CASCADE,
  label text NOT NULL,
  file_url text NOT NULL,
  storage_path text NOT NULL,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

CREATE OR REPLACE FUNCTION class_pages_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS class_pages_updated_at ON class_pages_portal123;
CREATE TRIGGER class_pages_updated_at
  BEFORE UPDATE ON class_pages_portal123
  FOR EACH ROW EXECUTE FUNCTION class_pages_set_updated_at();

DROP TRIGGER IF EXISTS class_weeks_updated_at ON class_weeks_portal123;
CREATE TRIGGER class_weeks_updated_at
  BEFORE UPDATE ON class_weeks_portal123
  FOR EACH ROW EXECUTE FUNCTION class_pages_set_updated_at();

ALTER TABLE class_pages_portal123 ENABLE ROW LEVEL SECURITY;
ALTER TABLE class_weeks_portal123 ENABLE ROW LEVEL SECURITY;
ALTER TABLE class_downloads_portal123 ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view class pages" ON class_pages_portal123;
CREATE POLICY "Anyone can view class pages"
  ON class_pages_portal123 FOR SELECT
  TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated users can insert class pages" ON class_pages_portal123;
CREATE POLICY "Authenticated users can insert class pages"
  ON class_pages_portal123 FOR INSERT
  TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "Authenticated users can update class pages" ON class_pages_portal123;
CREATE POLICY "Authenticated users can update class pages"
  ON class_pages_portal123 FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Authenticated users can delete class pages" ON class_pages_portal123;
CREATE POLICY "Authenticated users can delete class pages"
  ON class_pages_portal123 FOR DELETE
  TO authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can view class weeks" ON class_weeks_portal123;
CREATE POLICY "Anyone can view class weeks"
  ON class_weeks_portal123 FOR SELECT
  TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated users can insert class weeks" ON class_weeks_portal123;
CREATE POLICY "Authenticated users can insert class weeks"
  ON class_weeks_portal123 FOR INSERT
  TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "Authenticated users can update class weeks" ON class_weeks_portal123;
CREATE POLICY "Authenticated users can update class weeks"
  ON class_weeks_portal123 FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Authenticated users can delete class weeks" ON class_weeks_portal123;
CREATE POLICY "Authenticated users can delete class weeks"
  ON class_weeks_portal123 FOR DELETE
  TO authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can view class downloads" ON class_downloads_portal123;
CREATE POLICY "Anyone can view class downloads"
  ON class_downloads_portal123 FOR SELECT
  TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Authenticated users can insert class downloads" ON class_downloads_portal123;
CREATE POLICY "Authenticated users can insert class downloads"
  ON class_downloads_portal123 FOR INSERT
  TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "Authenticated users can delete class downloads" ON class_downloads_portal123;
CREATE POLICY "Authenticated users can delete class downloads"
  ON class_downloads_portal123 FOR DELETE
  TO authenticated USING (true);

-- Storage bucket for curriculum/download files
INSERT INTO storage.buckets (id, name, public)
VALUES ('class-downloads', 'class-downloads', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Anyone can view class download files in storage" ON storage.objects;
CREATE POLICY "Anyone can view class download files in storage"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'class-downloads');
DROP POLICY IF EXISTS "Authenticated users can upload class download files" ON storage.objects;
CREATE POLICY "Authenticated users can upload class download files"
  ON storage.objects FOR INSERT
  TO authenticated WITH CHECK (bucket_id = 'class-downloads');
DROP POLICY IF EXISTS "Authenticated users can delete class download files in storage" ON storage.objects;
CREATE POLICY "Authenticated users can delete class download files in storage"
  ON storage.objects FOR DELETE
  TO authenticated USING (bucket_id = 'class-downloads');

NOTIFY pgrst, 'reload schema';
