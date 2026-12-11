# Project memory

## Product intent & audience

- Upper Room Fellowship church portal (500 Sponseller Road, Columbiana, Ohio 44408): public-facing site with forms (contact, Realm signup, table group signup, rental), plus staff-facing admin area.
- Sermon content pipeline: import YouTube videos, parse titles/descriptions/text, AI tagging of untagged sermons.
- Backend is Supabase (Postgres + Edge Functions); user works directly with schema/functions via SQL and deploys functions from source.

## Brand personality & voice

- Warm, understated church identity; email templates use Georgia/serif, cream background (#F4F1E8), muted green accent (#83A682), soft white cards with rounded corners.

## Visual design & UX direction

- Inferred palette from email shell: #F4F1E8 cream, #83A682 green, #1E1E21 text, #6B6B6B secondary, #E5E5E5 dividers; serif body (Georgia), uppercase letter-spaced eyebrow headings.
- Email pattern: centered 640px white card on cream page, summary-table detail rows, HTML-escaped user input.
- Slide Maker: color-block layouts (Inset, Ribbon, Bento, etc.) use per-background accent colors for bars/panels/stripes; staff manage via Palette tab.

## Decisions, constraints & rationale

- Framework: Vite + React.
- Edge functions use Resend for email; `RESEND_API_KEY` / `RESEND_FROM_EMAIL` set at project level (shared across functions).
- `send-form-email` (JWT verify off, anonymous visitors): recipients read from `form_notification_settings_portal123` table (`notification_email`), supports comma-separated list, falls back to info@urfellowship.com only if row missing/empty. Handles formType: contact, realm, table_group (400 otherwise). Subjects sanitized; body HTML-escaped.
- `send-rental-email` separate (renter + configurable staff address).
- Other functions: `invite-staff` requires sign-in; `admin-bootstrap` does not.
- Security pattern: DB functions run elevated internally but executable only by authenticated staff.
- Applied `20261211034839_add_slide_background_accent_colors.sql`: Slide Maker backgrounds now have their own accent-color list (empty by default; built-in accents used until staff set theirs via Palette tab). Existing backgrounds unaffected; access rules unchanged.
- Apply pending migrations before investigating missing functions.
- Public DB functions include: `ai_tag_untagged_sermons`, `import_youtube_videos`, `parse_sermon_title`, `request_youtube_feed_check`, `sermon_text_to_paragraphs`, `split_sermon_description`, `staff_comms/staff_slide` timestamp triggers, YouTube XML helpers.
- YouTube integration: RSS/XML feed ingestion; staff-triggered on-demand feed check/import. Sermon pipeline: import → parse → paragraphs → AI tagging.
- Privilege inspection via system catalog; grants view name differs in this Postgres version.

## Open questions & assumptions

- Assumed: AI tagging runs in-database or calls an external service; mechanism unconfirmed.
- Unknown: whether frontend consumes DB functions via RPC; what `net_wait_response` serves; schemas for sermons, staff_comms, staff_slide.
- E2E email delivery via `send-form-email` not yet verified with a real submission.
- Admin UI for editing `form_notification_settings_portal123` assumed to exist; not independently confirmed.
- Pending offer: frontend queries a "site banner" table that doesn't exist in DB (page error); a banner migration has not been applied — awaiting user confirmation whether the feature is expected.