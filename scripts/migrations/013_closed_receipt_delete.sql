CREATE OR REPLACE FUNCTION schulverein_protect_file()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  app_id INTEGER;
  closed BOOLEAN;
BEGIN
  IF TG_OP = 'INSERT' THEN
    RETURN NEW;
  END IF;
  app_id := OLD.application_id;
  IF TG_OP = 'UPDATE' AND NEW.application_id IS DISTINCT FROM OLD.application_id THEN
    RAISE EXCEPTION 'revisionssicher: beleg darf nicht verschoben werden';
  END IF;
  IF TG_OP = 'DELETE' THEN
    SELECT a.voting_closed INTO closed FROM applications a WHERE a.id = app_id;
    IF NOT COALESCE(closed, FALSE)
       AND EXISTS (SELECT 1 FROM vote_records WHERE application_id = app_id) THEN
      RAISE EXCEPTION 'revisionssicher: belege einer abgeschlossenen abstimmung bleiben unverändert';
    END IF;
    RETURN OLD;
  END IF;
  IF EXISTS (SELECT 1 FROM vote_records WHERE application_id = app_id) THEN
    RAISE EXCEPTION 'revisionssicher: belege einer abgeschlossenen abstimmung bleiben unverändert';
  END IF;
  RETURN NEW;
END;
$$;
