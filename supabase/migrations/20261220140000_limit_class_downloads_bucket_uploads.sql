/*
# Limit file size and type on the class-downloads storage bucket

1. Problem
- class-downloads was created (20261218120000_create_class_pages_tables.sql)
  with no file_size_limit or allowed_mime_types, and is public: true. It
  holds curriculum PDFs/worksheets (class- and week-level downloads) and
  uploaded week audio. The upload inputs feeding it have no `accept`
  restriction at all for the downloads/files flow, so nothing currently
  stops an HTML/script file being uploaded and served as live markup from
  the public bucket origin - the same gap already found and fixed once for
  the staff slide buckets (20261112015357_limit_staff_slide_bucket_uploads.sql).

2. Fix
- Set a 50 MB file size limit (audio files run larger than PDFs/worksheets)
  and an allowlist covering the file types this feature actually uses:
  PDF, Word documents, images, and common audio formats.
*/

UPDATE storage.buckets
SET file_size_limit = 52428800,
    allowed_mime_types = ARRAY[
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif',
      'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/webm'
    ]
WHERE id = 'class-downloads';
