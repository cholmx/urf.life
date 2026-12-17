/*
  # Extend the manual YouTube check's wait window

  1. Problem
     `request_youtube_feed_check()` (the "Check YouTube Now" button)
     sends its feed request allowing up to 10 seconds for YouTube to
     answer (timeout_milliseconds := 10000), but only waited up to 8
     seconds (net_wait_response(request_id, 16, 0.5)) before giving up
     and showing "YouTube is taking longer than usual to respond - try
     again in a few seconds." If the real round-trip consistently takes
     close to that 10-second allowance, an 8-second wait can never
     catch it - the button fails every time instead of occasionally,
     and "try again" doesn't help since the same timing repeats. The
     AI-tagging feature right next to it already waits up to 30 seconds
     (60 attempts * 0.5s) and doesn't have this problem.

  2. Modified Functions
     - `request_youtube_feed_check()`: wait raised to 40 attempts * 0.5s
       (20 seconds) - comfortably past the request's own 10-second
       allowance, the same margin the AI-tagging feature already has.
       No other behavior changes; the timeout summary/error paths and
       the import hand-off are untouched.

  3. Security
     - Unchanged and re-asserted after the rewrite: SECURITY DEFINER,
       search_path pinned to public/extensions/net, EXECUTE revoked
       from PUBLIC and anon, granted only to authenticated (plus
       service_role, which the import hand-off benefits from).

  4. Notes
     - CREATE OR REPLACE keeps the same signature (returns jsonb), so
       no dependent grants or policies need rework.
     - The shorter wait previously timed out while the underlying HTTP
       request was still in flight; the new window lets the wait catch
       the response instead of reporting a false timeout.
*/

CREATE OR REPLACE FUNCTION public.request_youtube_feed_check()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions', 'net'
AS $function$
DECLARE
request_id bigint;
resp record;
import_result jsonb;
BEGIN
SELECT net.http_get(url := public.youtube_feed_url(), timeout_milliseconds := 10000) INTO request_id;

SELECT * INTO resp FROM net_wait_response(request_id, 40, 0.5);

IF resp.status_code IS NULL THEN
RETURN jsonb_build_object('status', 'timeout', 'message', 'YouTube is taking longer than usual to respond - try again in a few seconds.');
END IF;

IF resp.status_code >= 300 THEN
RETURN jsonb_build_object('status', 'error', 'message', format('The YouTube feed request failed (status %s).', resp.status_code));
END IF;

import_result := public.import_youtube_videos();
RETURN jsonb_build_object('status', 'ok') || coalesce(import_result, '{}'::jsonb);
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.request_youtube_feed_check() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.request_youtube_feed_check() FROM anon;
GRANT EXECUTE ON FUNCTION public.request_youtube_feed_check() TO authenticated;
