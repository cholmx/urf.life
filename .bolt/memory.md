# Project memory

## Product intent & audience

- Upper Room Fellowship church portal (500 Sponseller Road, Columbiana, Ohio 44408): public-facing site with forms (contact, Realm signup, table group signup, rental), staff-facing admin area, and Class Pages (public class pages at `/classes/:slug` with staff-managed weeks and downloadable curriculum files).
- Sermon content pipeline: import YouTube videos, parse titles/descriptions/text, AI tagging of untagged sermons.
- Backend is Supabase (Postgres + Edge Functions); user works directly with schema/functions via SQL and deploys functions from source.

## Brand personality & voice

- Warm, understated church identity; email templates use Georgia/serif, cream background (#F4F1E8), muted green accent (#83A682), soft white cards with rounded corners.

## Visual design & UX direction

- Inferred palette from email shell: #F4F1E8 cream, #83A682 green, #1E1E21 text, #6B6B6B secondary, #E5E5E5 dividers; serif body (Georgia), uppercase letter-spaced eyebrow headings.
- Email pattern: centered 640px white card on cream page, summary-table detail rows, HTML-escaped user input.
- Slide Maker: color-block layouts (Inset, Ribbon, Bento, etc.) use per-background accent colors; staff manage via Palette tab.
- Site-wide banner feature: staff compose message + optional link in admin, toggle visibility; hidden by default.

## Decisions, constraints & rationale

- Framework: Vite + React.
- Edge functions use Resend for email; `RESEND_API_KEY` / `RESEND_FROM_EMAIL` set at project level (shared across functions).
- `send-form-email` (JWT verify off, anonymous visitors): recipients read from `form_notification_settings_portal123` table (`notification_email`), supports comma-separated list, falls back to info@urfellowship.com only if row missing/empty. Handles formType: contact, realm, table_group (400 otherwise). Subjects sanitized; body HTML-escaped.
- `send-rental-email` separate (renter + configurable staff address). `invite-staff` requires sign-in; `admin-bootstrap` does not.
- Security pattern: DB functions run elevated internally but executable only by authenticated staff; public visitor role is strictly read-only — DB default behavior grants broad write access to public, so explicit tightening grants are added to every new table.
- Class Pages feature (migration `20261218120000_create_class_pages_tables.sql`): three tables (classes with staff-chosen slug, weeks, downloadable files) plus a public storage bucket for curriculum files. Unlisted classes still viewable by anyone with the link. Cascading deletes (class → weeks/files). Timestamps track last edits. Added extra grant: staff can update (reorder) download files.
- Applied migrations: slide background accent colors, site banner table (public read-only, staff-only write), class pages tables.
- Apply pending migrations before investigating missing functions.
- Public DB functions include: `ai_tag_untagged_sermons`, `import_youtube_videos`, `parse_sermon_title`, `request_youtube_feed_check`, `sermon_text_to_paragraphs`, `split_sermon_description`, staff_comms/staff_slide timestamp triggers, YouTube XML helpers.
- YouTube integration: RSS/XML feed ingestion; channel ID `UCQtl2NJ6-SnnsgMXpsV1K6w`. Hourly scheduled feed check (~xx:10); manual on-demand checks available. Wait-window extended so slow responses complete instead of false-timing out (verified ~11s).
- Feed health inspection: query `net._http_response` for recent status codes/error messages; healthy = status 200 with channel ID present in content.
- Privilege inspection via system catalog; grants view name differs in this Postgres version.

## Open questions & assumptions

- Assumed: AI tagging runs in-database or calls an external service; mechanism unconfirmed.
- Unknown: whether frontend consumes DB functions via RPC; what `net_wait_response` serves; schemas for sermons, staff_comms, staff_slide.
- E2E email delivery via `send-form-email` not yet verified with a real submission.
- Admin UI for editing `form_notification_settings_portal123` assumed to exist; not independently confirmed.
- Assumed: frontend renders the site banner from the (now existing) table; public-site banner styling unverified.
- Class Pages admin screens and public `/classes/:slug` frontend pages not yet built/verified; storage bucket contents untested.