/*
# Add video and audio to a class week

## Problem
A week's content was text-only - no way to attach a video (e.g. a
recorded teaching) or an audio file (e.g. a sermon-style recording) to
that week's page.

## What this does
Adds two columns to class_weeks_portal123:
- video_url: a YouTube link, embedded the same way SermonBlog/Growth
  Campaign video updates already are (getYouTubeEmbedUrl).
- audio_url / audio_storage_path: an uploaded audio file (stored in the
  existing class-downloads bucket, same pattern as a week's downloads),
  played with a plain HTML5 <audio> element.

All three (text, video, audio) are independent and optional - a week
can have any combination, not just one.
*/

ALTER TABLE class_weeks_portal123
  ADD COLUMN IF NOT EXISTS video_url text,
  ADD COLUMN IF NOT EXISTS audio_url text,
  ADD COLUMN IF NOT EXISTS audio_storage_path text;

NOTIFY pgrst, 'reload schema';
