# Project memory

## Product intent & audience

- Upper Room Fellowship church portal (500 Sponseller Road, Columbiana, Ohio 44408): public-facing site with forms (contact, Realm signup, table group signup, rental), staff-facing admin area, and Class Pages (public class pages at `/classes/:slug` with staff-managed weeks and downloadable curriculum files).
- Sermon content pipeline: import YouTube videos, parse titles/descriptions/text, AI tagging of untagged sermons.
- Backend is Supabase (Postgres + Edge Functions); user works directly with schema/functions via SQL and deploys functions from source.

## Brand personality & voice

- Warm, understated church identity; email templates use Georgia/serif, cream background (#F4F1E8), muted green accent (#83A682), soft white cards with rounded corners.

## Visual design & UX direction

- Inferred palette: #F4F1E8 cream, #83A682 green, #1E1E21 text, #6B6B6B secondary, #E5E5E5 dividers; serif body (Georgia), uppercase letter-spaced eyebrow headings.
- Email pattern: centered 640px white card on cream page, summary-table detail rows, HTML-escaped user input.
- Slide Maker: color-block layouts (Inset, Ribbon, Bento, etc.) use per-background accent colors; staff manage via Palette tab.
- Site banner: staff compose message + optional link in admin, toggle visibility; hidden by default. New optional settings (details text block + start/end dates) extend this: details open beneath the bar with simple formatting (bold, italic, headings, bullets, links); no arrow shown when details empty; dates narrow visibility but master toggle must still be on.

## Decisions, constraints & rationale

- Framework: Vite + React.
- Edge functions use Resend for email; `RESEND_API_KEY` / `RESEND_FROM_EMAIL` set at project level (shared across functions).
- `send-form-email` (JWT verify off, anonymous visitors): recipients read from `form_notification_settings_portal123` table (`notification_email`), comma-separated list supported, falls back to info@urfellowship.com only if row missing/empty. Handles formType: contact, realm, table_group (400 otherwise). Subjects sanitized; body HTML-escaped.
- `send-rental-email` separate (renter + configurable staff address). `invite-staff` requires sign-in; `admin-bootstrap` does not.
- Security pattern: DB functions run elevated internally but executable only by authenticated staff; public visitor role strictly read-only — explicit tightening grants added to every new table (DB defaults grant broad public write).
- Class Pages (migration `20261218120000`): tables for classes (staff-chosen slug), weeks, downloadable files + public storage bucket. Unlisted classes viewable by link. Cascading deletes (class → weeks/files). Staff can reorder download files.
- Migration `20261220100000_add_week_level_files.sql`: download files can attach to a specific week instead of only class-level; unattached files show on class main page unchanged; week deletion cascades to its files; access rules unchanged (public read, staff write).
- Staff announcements of type "Class" can link to a Class Page via optional `class_page_id` FK (`ON DELETE SET NULL`). Class cards can show sign-up buttons plus a "View Class Content" link.
- Migration `20261226120000_site_banner_more_options.sql` applied and verified: banner gains optional details text block (formatted content below the bar) and start/end scheduling dates. Access rules and existing banner settings unchanged.
- Apply pending migrations before investigating missing functions.
- Public DB functions include: `ai_tag_untagged_sermons`, `import_youtube_videos`, `parse_sermon_title`, `request_youtube_feed_check`, `sermon_text_to_paragraphs`, `split_sermon_description`, staff_comms/staff_slide timestamp triggers, YouTube XML helpers.
- YouTube integration: RSS/XML feed ingestion; channel ID `UCQtl2NJ6-SnnsgMXpsV1K6w`. Hourly scheduled feed check (~xx:10); manual on-demand checks available; wait-window extended (verified ~11s).
- Feed health inspection: query `net._http_response` for status codes/errors; healthy = 200 with channel ID in content.
- Privilege inspection via system catalog; grants view name differs in this Postgres version.

## Open questions & assumptions

- Assumed: AI tagging runs in-database or calls an external service; mechanism unconfirmed.
- Unknown: whether frontend consumes DB functions via RPC; what `net_wait_response` serves; schemas for sermons, staff_comms, staff_slide.
- E2E email delivery via `send-form-email` not yet verified with a real submission.
- Admin UI for editing `form_notification_settings_portal123` assumed to exist; not confirmed.
- Banner: staff editor and public display do not yet use the new details/date options — UI updates needed. Details formatting rendering on the public site unverified.
- Class Pages admin screens and public `/classes/:slug` frontend pages not yet built/verified; storage bucket contents untested; week-level file attachment UI not yet built; admin UI for linking Class announcements to class pages not yet built.