-- Allow sealed Förderanträge that were approved outside the app (no ballots).
CREATE OR REPLACE FUNCTION schulverein_record_matches(app_id INTEGER)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM vote_records r
    WHERE r.application_id = app_id
      AND (
        (
          r.proof LIKE 'legacy-external-v1:%'
          AND r.approved IS TRUE
          AND r.eligible_count = 0
          AND r.yes_count = 0
          AND r.no_count = 0
          AND NOT EXISTS (
            SELECT 1 FROM vote_record_ballots b WHERE b.record_id = r.id
          )
        )
        OR (
          r.eligible_count = (
            SELECT count(*) FROM vote_record_ballots b WHERE b.record_id = r.id
          )
          AND r.yes_count = (
            SELECT count(*) FROM vote_record_ballots b
            WHERE b.record_id = r.id AND b.decision = 'yes'
          )
          AND r.no_count = (
            SELECT count(*) FROM vote_record_ballots b
            WHERE b.record_id = r.id AND b.decision = 'no'
          )
          AND r.approved = (r.eligible_count > 0 AND r.yes_count * 2 > r.eligible_count)
        )
      )
  );
$$;
