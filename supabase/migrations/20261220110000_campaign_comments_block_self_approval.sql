/*
# Prevent anonymous commenters from self-approving campaign comments

1. Security
- The anon INSERT policy on `campaign_comments` was `WITH CHECK (true)` with
  no column-scoped GRANT, so a direct API call (not just the app's own form)
  could insert a comment with `is_approved: true` and a forged `admin_reply`,
  which the anon SELECT policy (`is_approved = true`) would then show to
  every visitor with zero moderation. This is the identical bug already
  fixed on `living_stones_photos` (see
  20261112015216_living_stones_photos_block_self_approval.sql) - applying
  the same fix here.

2. Notes
- Only `author_name`, `author_email`, and `comment_text` are fields a
  legitimate anonymous submission needs to set; `is_approved` now must be
  `false` at insert time, and `admin_reply`/`approved_at` can no longer be
  set at insert time at all - only the moderation screen (authenticated,
  via UPDATE) sets those.
*/

REVOKE INSERT ON TABLE public.campaign_comments FROM anon;

GRANT INSERT (author_name, author_email, comment_text, is_approved)
  ON TABLE public.campaign_comments TO anon;

DROP POLICY IF EXISTS "Anyone can submit comments" ON public.campaign_comments;

CREATE POLICY "Anyone can submit comments"
  ON public.campaign_comments FOR INSERT
  TO anon
  WITH CHECK (is_approved IS NOT TRUE);
