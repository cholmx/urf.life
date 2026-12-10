# Project memory

## Product intent & audience

- Project uses Supabase (Postgres) as backend; user works directly with database schema/functions via SQL.
- Domain centers on sermon content: importing YouTube videos, parsing sermon titles/descriptions/text, AI tagging of untagged sermons.
- Staff-facing admin area; operations restricted to signed-in staff (e.g., staff_comms, staff_slide tables, YouTube feed check).

## Brand personality & voice

- No signals yet.

## Visual design & UX direction

- No signals yet beyond a Vite + React frontend.

## Decisions, constraints & rationale

- Framework: Vite + React.
- Security pattern: DB functions run with elevated rights internally but are executable only by authenticated staff, not public (verified via grants/privileges).
- "Check YouTube now" migration existed on disk but was unapplied; applying pending migrations before investigating missing functions is the working approach.
- Database functions in `public` schema: `ai_tag_untagged_sermons`, `extract_youtube_video_id`, `import_youtube_videos`, `net_wait_response`, `parse_sermon_title`, `request_youtube_feed_check`, `sermon_text_to_paragraphs`, `split_sermon_description`, `staff_comms_set_updated_at`, `staff_slide_set_updated_at`, `to_title_case`, `youtube_feed_url`, `youtube_unescape_xml`.
- YouTube integration: RSS/XML feed ingestion (`youtube_feed_url`, `youtube_unescape_xml`, `extract_youtube_video_id`); staff can trigger on-demand feed check + sermon import via `request_youtube_feed_check`.
- Sermon pipeline: import → title/description/text parsing → paragraph splitting → AI tagging.
- Privilege inspection: use system catalog for privileges; the grants view name differs in this Postgres version.

## Open questions & assumptions

- Assumed: AI tagging runs in-database or calls an external service; mechanism unconfirmed.
- Unknown: whether frontend consumes these functions via RPC, and what `net_wait_response` serves.
- Unknown: table schemas for sermons, staff_comms, staff_slide.