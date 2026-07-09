-- Idempotency: prevent duplicate raw_leads for the same (org, source, external_id) triple
-- when external_id is set. Rows with synthetic external_id (local_<uuid>) are inherently unique.
CREATE UNIQUE INDEX IF NOT EXISTS raw_leads_source_external_uniq
  ON raw_leads (organization_id, source, external_id);
