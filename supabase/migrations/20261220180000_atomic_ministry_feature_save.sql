/*
# Make saving a ministry and its features atomic

1. Problem
- AdminMinistries.jsx's handleSubmit does insert/update the ministry, then
  deletes all its ministry_features_portal123 rows, then inserts the new
  set - three separate sequential client calls. If the delete succeeds
  but the insert then fails (bad row, dropped connection), the ministry
  is left with zero features until the next successful save, with no
  rollback.

2. Fix
- save_ministry_with_features(...) does the upsert and the feature swap
  inside one plpgsql function body (one transaction) - a failure anywhere
  in it rolls back everything, so a ministry's features are never wiped
  without the new set actually landing.
- Takes ministry_id as NULL for a new ministry (the function creates it
  and returns its id) or an existing id to update in place - this also
  removes the separate "insert then assume inserted[0].id exists" step
  that could throw if an insert's own read-back were ever empty.
*/

CREATE OR REPLACE FUNCTION public.save_ministry_with_features(
  p_ministry_id uuid,
  p_ministry jsonb,
  p_features jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  result_id uuid;
BEGIN
  IF p_ministry_id IS NULL THEN
    INSERT INTO ministries_portal123 (
      title, description, leader_name, leader_role, age_group, is_active, display_order
    )
    VALUES (
      p_ministry->>'title',
      p_ministry->>'description',
      p_ministry->>'leader_name',
      p_ministry->>'leader_role',
      coalesce(p_ministry->>'age_group', 'All Ages'),
      coalesce((p_ministry->>'is_active')::boolean, true),
      coalesce((p_ministry->>'display_order')::int, 0)
    )
    RETURNING id INTO result_id;
  ELSE
    UPDATE ministries_portal123 SET
      title = p_ministry->>'title',
      description = p_ministry->>'description',
      leader_name = p_ministry->>'leader_name',
      leader_role = p_ministry->>'leader_role',
      age_group = coalesce(p_ministry->>'age_group', 'All Ages'),
      is_active = coalesce((p_ministry->>'is_active')::boolean, true)
    WHERE id = p_ministry_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Ministry % not found.', p_ministry_id;
    END IF;

    result_id := p_ministry_id;
  END IF;

  -- Always clear existing features first, even when the new list is
  -- empty - otherwise removing every feature from a ministry left the
  -- old rows in place, same as the original client-side behavior.
  DELETE FROM ministry_features_portal123 WHERE ministry_id = result_id;

  INSERT INTO ministry_features_portal123 (ministry_id, feature_text, display_order)
  SELECT result_id, f->>'feature_text', (f->>'display_order')::int
  FROM jsonb_array_elements(p_features) AS f;

  RETURN result_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.save_ministry_with_features(uuid, jsonb, jsonb) TO authenticated;
