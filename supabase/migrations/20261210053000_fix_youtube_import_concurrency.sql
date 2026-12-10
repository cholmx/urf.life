/*
# Fix YouTube import concurrency bugs

## Problems found
1. import_youtube_videos() has no guard against running twice at once -
   two staff clicking "Check YouTube Now" near-simultaneously, or a
   manual click overlapping the hourly cron's own import step, can both
   pass the "is this video_id already imported" check for the same new
   video before either commits, then one's insert hits the unique
   constraint on youtube_video_id and the whole call aborts with a raw
   "duplicate key value violates unique constraint" instead of the clean
   jsonb summary callers expect.
2. request_youtube_feed_check() fires its feed request with
   `PERFORM net.http_get(...)`, discarding the request id entirely, then
   waits by matching net._http_response on content LIKE the channel id
   plus "created since this call started" - not the specific request
   this call made. Two near-simultaneous calls can each see a response
   that actually belongs to the *other* call's fetch.

## Fixes
1. pg_try_advisory_xact_lock around the whole import - automatically
   released at the end of this call's transaction (RPC calls run in
   their own transaction) regardless of which return path is taken, so
   nothing to remember to unlock. A second overlapping call just returns
   immediately instead of racing on inserts. The per-video insert is also
   wrapped in its own exception handler as a backstop, so even a
   near-impossible gap between the lock and the insert degrades to
   "skip this one, keep going" instead of aborting the batch.
2. request_youtube_feed_check now captures the real request id from
   net.http_get and waits on it via net_wait_response (the same
   id-based helper ai_tag_untagged_sermons already uses correctly) -
   it only ever proceeds once *its own* request has actually landed.
*/

CREATE OR REPLACE FUNCTION public.import_youtube_videos()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions', 'net'
AS $function$
declare
channel_id constant text := 'UCQtl2NJ6-SnnsgMXpsV1K6w';
latest record;
feed_xml text;
entries text[];
entry text;
video_id text;
raw_title text;
published text;
raw_description text;
parsed jsonb;
series_id uuid;
description_parts jsonb;
existing_id uuid;
imported_count int := 0;
backfilled_count int := 0;
skipped_count int := 0;
unmatched_count int := 0;
begin
if not pg_try_advisory_xact_lock(hashtext('import_youtube_videos')) then
  raise warning 'import_youtube_videos: another import is already running, skipping this one';
  return jsonb_build_object('imported', 0, 'backfilled', 0, 'skipped', 0, 'unmatched', 0, 'error', 'another import is already in progress');
end if;

select r.status_code, r.content, r.created into latest
from net._http_response r
where r.content like '%' || channel_id || '%'
order by r.created desc
limit 1;

if latest.created is null then
raise warning 'import_youtube_videos: no feed response has been saved yet';
return jsonb_build_object('imported', 0, 'backfilled', 0, 'skipped', 0, 'unmatched', 0, 'error', 'no feed response saved yet');
end if;

if latest.status_code is null or latest.status_code >= 300 then
raise warning 'import_youtube_videos: latest feed fetch failed - status %', latest.status_code;
return jsonb_build_object('imported', 0, 'backfilled', 0, 'skipped', 0, 'unmatched', 0, 'error', format('feed fetch failed (status %s)', latest.status_code));
end if;

if latest.created < now() - interval '3 hours' then
raise warning 'import_youtube_videos: latest feed response is stale (saved %)', latest.created;
return jsonb_build_object('imported', 0, 'backfilled', 0, 'skipped', 0, 'unmatched', 0, 'error', 'latest feed response is stale');
end if;

feed_xml := latest.content;
if feed_xml is null or feed_xml = '' then
raise warning 'import_youtube_videos: feed response had no body';
return jsonb_build_object('imported', 0, 'backfilled', 0, 'skipped', 0, 'unmatched', 0, 'error', 'feed response had no body');
end if;

-- Splitting on the literal "<entry>" tag turns the feed into one chunk
-- per video (the first chunk, before any <entry>, is header junk and
-- is skipped below by starting the loop at index 2).
entries := regexp_split_to_array(feed_xml, '<entry>');

for i in 2 .. array_length(entries, 1) loop
entry := entries[i];

video_id := (regexp_match(entry, '<yt:videoId>([^<]*)</yt:videoId>'))[1];
if video_id is null then
continue;
end if;

-- Already imported - nothing to do.
select id into existing_id from sermons_portal123 where youtube_video_id = video_id limit 1;
if existing_id is not null then
skipped_count := skipped_count + 1;
continue;
end if;

-- Matches an existing manually-entered sermon (same video, found by
-- extracting the ID from its stored youtube_url) - just claim it,
-- leave every other field exactly as staff entered it.
select id into existing_id
from sermons_portal123
where youtube_video_id is null
and extract_youtube_video_id(youtube_url) = video_id
limit 1;
if existing_id is not null then
update sermons_portal123 set youtube_video_id = video_id where id = existing_id;
backfilled_count := backfilled_count + 1;
continue;
end if;

raw_title := youtube_unescape_xml((regexp_match(entry, '<title>([^<]*)</title>'))[1]);
published := (regexp_match(entry, '<published>([^<]*)</published>'))[1];
raw_description := youtube_unescape_xml((regexp_match(entry, '<media:description>([^<]*)</media:description>'))[1]);

parsed := parse_sermon_title(raw_title);
if parsed is null then
raise notice 'import_youtube_videos: skipping "%" - title does not match "Series :: Name // Speaker" or "Name // Speaker"', raw_title;
unmatched_count := unmatched_count + 1;
continue;
end if;

series_id := null;
if parsed->>'series' is not null then
select id into series_id from sermon_series_portal123 where lower(name) = lower(parsed->>'series') limit 1;
if series_id is null then
insert into sermon_series_portal123 (name, description, start_date)
values (parsed->>'series', '', current_date)
returning id into series_id;
end if;
end if;

description_parts := split_sermon_description(raw_description);

begin
insert into sermons_portal123 (
title, speaker, sermon_date, youtube_url, youtube_video_id,
summary, discussion_questions, tags, sermon_series_id
) values (
parsed->>'sermon_name',
parsed->>'speaker',
coalesce(published::date, current_date),
'https://www.youtube.com/watch?v=' || video_id,
video_id,
coalesce(description_parts->>'summary', ''),
coalesce(description_parts->>'discussion_questions', ''),
'{}',
series_id
);
imported_count := imported_count + 1;
exception when unique_violation then
-- A concurrent call (shouldn't happen with the advisory lock above,
-- but costs nothing to also handle directly) already imported this
-- exact video between this call's "already imported" check above and
-- this insert - count it as skipped rather than aborting the batch.
skipped_count := skipped_count + 1;
end;
end loop;

raise notice 'import_youtube_videos: imported %, backfilled %, skipped %, % not yet in the expected title format',
imported_count, backfilled_count, skipped_count, unmatched_count;

return jsonb_build_object(
'imported', imported_count,
'backfilled', backfilled_count,
'skipped', skipped_count,
'unmatched', unmatched_count
);
end;
$function$;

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

SELECT * INTO resp FROM net_wait_response(request_id, 16, 0.5);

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

REVOKE EXECUTE ON FUNCTION public.import_youtube_videos() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.import_youtube_videos() FROM anon;
GRANT EXECUTE ON FUNCTION public.import_youtube_videos() TO authenticated;

REVOKE EXECUTE ON FUNCTION public.request_youtube_feed_check() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.request_youtube_feed_check() FROM anon;
GRANT EXECUTE ON FUNCTION public.request_youtube_feed_check() TO authenticated;
