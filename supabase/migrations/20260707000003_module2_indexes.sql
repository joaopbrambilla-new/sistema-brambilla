-- ============================================================
-- MODULE 2: Additional FK indexes (missing from initial migration)
-- Postgres does not auto-index FK columns.
-- ============================================================
CREATE INDEX ON clients (gestor_id);
CREATE INDEX ON clients (social_media_id);
CREATE INDEX ON clients (supervisor_id);
CREATE INDEX ON client_credentials (organization_id);
CREATE INDEX ON knowledge_blocks (organization_id);
CREATE INDEX ON ad_integrations (client_id);
