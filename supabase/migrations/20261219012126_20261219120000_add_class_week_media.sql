/*
  # Add video and audio to a class week

  1. Problem
     A week's content was text-only - no way to attach a video (e.g. a
     recorded teaching) or an audio file (e.g. a sermon-style recording)
     to that week's page.

  2. Modified Tables
     - `class_weeks_portal123`: three new optional columns:
       - `video_url`: a YouTube link, embedded the same way
         SermonBlog/Growth Campaign video updates already are
         (getYouTubeEmbedUrl).
       - `audio_url` / `audio_storage_path`: an uploaded audio file
         (stored in the existing class-downloads bucket, same pattern
         as a week's downloads), played with a plain HTML5 <audio>
         element. The path enables deleting the underlying file later.
     - All three (text, video, audio) are independent and optional - a
       week can have any combination, not just one.

  3. Security
     - No changes: RLS, policies, and grants are unchanged. The
       existing table-level grants on `class_weeks_portal123` already
       cover the new columns (anon SELECT-only, authenticated full
       CRUD).

  4. Notes
     - Idempotent: ADD COLUMN IF NOT EXISTS, safe to re-run.
     - NOTIFY pgrst reloads the Data API schema cache so the new
       columns are visible to the app immediately.
*/

ALTER TABLE class_weeks_portal123
  ADD COLUMN IF NOT EXISTS video_url text,
  ADD COLUMN IF NOT EXISTS audio_url text,
  ADD COLUMN IF NOT EXISTS audio_storage_path text;

NOTIFY pgrst, 'reload schema';
