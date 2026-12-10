# Project memory

## Product intent & audience

- Project uses Supabase (Postgres) as backend; user works directly with database schema/functions via SQL.
- Domain centers on sermon content: importing YouTube videos, parsing sermon titles/descriptions/text, AI tagging of untagged sermons.
- Staff-facing operations implied (e.g., staff_comms, staff_slide tables with updated_at triggers).

## Brand personality & voice

- No signals yet.

## Visual design & UX direction

- No signals yet beyond a Vite + React frontend.

## Decisions, constraints & rationale

- Framework: Vite + React.
- Database functions in `public` schema (12 as of this turn): `ai_tag_untagged_sermons`, `extract_youtube_video_id`, `import_youtube_videos`, `net_wait_response`, `parse_sermon_title`, `sermon_text_to_paragraphs`, `split_sermon_description`, `staff_comms_set_updated_at`, `staff_slide_set_updated_at`, `to_title_case`, `youtube_feed_url`, `youtube_unescape_xml`.
- YouTube integration exists (feed ingestion via RSS/XML parsing helpers: `youtube_feed_url`, `youtube_unescape_xml`, `extract_youtube_video_id`).
- Sermon data pipeline: import → title/description/text parsing → paragraph splitting → AI tagging.

## Open questions & assumptions

- Assumed: AI tagging runs in-database or calls an external service; mechanism unconfirmed.
- Unknown: whether frontend consumes these functions via RPC, and what `net_wait_response` serves.
- Unknown: table schemas for sermons, staff_comms, staff_slide.