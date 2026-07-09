-- ============================================================
-- MODULE 9: Painel Gerencial / Configurações
-- uazapi_instances, org_secrets, webhook_routes
-- ALTER raw_leads: status + error_message
-- ============================================================

-- ── uazapi_instances ─────────────────────────────────────────
CREATE TABLE uazapi_instances (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  label           text        NOT NULL,
  number          text        NOT NULL,
  base_url        text        NOT NULL,
  token_encrypted text        NOT NULL,
  is_active       boolean     NOT NULL DEFAULT true,
  created_at      timestamptz DEFAULT now(),
  updated_at      timestamptz DEFAULT now()
);

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON uazapi_instances
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX ON uazapi_instances (organization_id);

ALTER TABLE uazapi_instances ENABLE ROW LEVEL SECURITY;

CREATE POLICY "uazapi_internal_select"
  ON uazapi_instances FOR SELECT
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "uazapi_admin_insert"
  ON uazapi_instances FOR INSERT
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin_master'
  );

CREATE POLICY "uazapi_admin_update"
  ON uazapi_instances FOR UPDATE
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin_master'
  )
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin_master'
  );

CREATE POLICY "uazapi_admin_delete"
  ON uazapi_instances FOR DELETE
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin_master'
  );

-- ── org_secrets ───────────────────────────────────────────────
CREATE TABLE org_secrets (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  key             text        NOT NULL,
  value_encrypted text        NOT NULL,
  updated_at      timestamptz DEFAULT now(),
  UNIQUE (organization_id, key)
);

ALTER TABLE org_secrets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "org_secrets_admin_all"
  ON org_secrets FOR ALL
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin_master'
  )
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin_master'
  );

-- ── webhook_routes ────────────────────────────────────────────
CREATE TABLE webhook_routes (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  source          text        NOT NULL CHECK (source IN ('meta', 'google', 'make', 'manual')),
  pipeline_id     uuid        NOT NULL REFERENCES pipelines(id) ON DELETE CASCADE,
  is_active       boolean     NOT NULL DEFAULT true,
  created_at      timestamptz DEFAULT now(),
  UNIQUE (organization_id, source)
);

ALTER TABLE webhook_routes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "webhook_routes_admin_all"
  ON webhook_routes FOR ALL
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin_master'
  )
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin_master'
  );

-- ── raw_leads ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS raw_leads (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  source          text        NOT NULL,
  external_id     text        NOT NULL,
  payload         jsonb       NOT NULL,
  status          text        NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processed', 'error')),
  error_message   text,
  created_at      timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS raw_leads_org_status_idx
  ON raw_leads (organization_id, status, created_at DESC);
