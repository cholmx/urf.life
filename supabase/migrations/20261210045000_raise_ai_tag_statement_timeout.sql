/*
# Fix "canceling statement due to statement timeout" on Tag Untagged Sermons

1. Problem
- ai_tag_untagged_sermons() loops over its whole batch synchronously,
  firing one Anthropic API call per sermon and waiting (via
  net_wait_response) for each to land before moving to the next. The
  admin button calls it with batch_size: 50 - even at a few seconds per
  sermon, that easily runs past the authenticated role's default
  statement_timeout (short, meant for ordinary queries), and Postgres
  kills the whole call with no sermons tagged at all.

2. Fix
- ALTER FUNCTION ... SET statement_timeout applies only while this one
  function runs (not a role-wide change, and nothing to remember to set
  on every future connection) - generous enough to cover a genuinely
  large batch, while every other query on this role keeps its normal
  (short) timeout.
- The admin button itself (SermonsManager.jsx) now calls this in small
  batches and loops client-side instead of one batch_size: 50 call, so
  in practice no single call runs anywhere near this long - this is
  just the safety net for an unusually slow batch.
*/

alter function ai_tag_untagged_sermons(int) set statement_timeout = '300s';
