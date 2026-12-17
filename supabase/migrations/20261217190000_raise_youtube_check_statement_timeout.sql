/*
# Fix "canceling statement due to statement timeout" on Check YouTube Now

## Problem
The previous migration (20261217180000) extended
request_youtube_feed_check()'s internal wait from 8 to 20 seconds to
stop it from reporting a false timeout on a slow-but-successful
YouTube response. That fixed the false timeout, but the function can
now legitimately run past the authenticated role's default
statement_timeout (short, meant for ordinary queries) - so instead of
the function's own graceful timeout message, Postgres now kills the
call outright with "canceling statement due to statement timeout"
once it runs long enough.

This is the exact same class of bug already fixed once for the
AI-tagging feature (see 20261210045000_raise_ai_tag_statement_timeout.sql) -
same fix here.

## What this does
ALTER FUNCTION ... SET statement_timeout applies only while this one
function runs, not a role-wide change - generous enough to cover the
20-second wait plus the import step that follows it, while every other
query on this role keeps its normal (short) timeout.
*/

ALTER FUNCTION public.request_youtube_feed_check() SET statement_timeout = '30s';
