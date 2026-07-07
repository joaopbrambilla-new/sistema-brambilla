-- ============================================================
-- MODULE 2: Base de Clientes
-- Step 4: clients (without circular FK columns)
-- Steps 5-7: ALTER TABLE profiles ADD COLUMN client_id + constraints
-- Steps 8-10: ALTER TABLE clients ADD COLUMN gestor_id, social_media_id, supervisor_id
-- knowledge_blocks, client_credentials, ad_integrations (schema only)
-- set_updated_at triggers + indexes + RLS
-- ============================================================

-- ============================================================
-- Step 4: clients
-- gestor_id, social_media_id, supervisor_id: added via ALTER below (steps 8-10)
-- converted_from_lead_id: added in Module 3
-- Soft delete: deleted_at IS NOT NULL excluded by RLS SELECT/UPDATE policies
-- ============================================================
CREATE TABLE clients (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid        NOT NULL REFERENCES organizations(id),
  name             text        NOT NULL,
  status           text        DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  media_budget     numeric,
  platforms        text[],
  account_links    jsonb       DEFAULT '{}',
  has_external_crm boolean     DEFAULT false,
  deleted_at       timestamptz,
  created_at       timestamptz DEFAULT now(),
  updated_at       timestamptz DEFAULT now()
);

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON clients
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX ON clients (organization_id);
CREATE INDEX ON clients (organization_id) WHERE deleted_at IS NULL;

-- ============================================================
-- Steps 5-7: ALTER TABLE profiles — add client_id + constraints
-- ============================================================
ALTER TABLE profiles ADD COLUMN client_id uuid REFERENCES clients(id);

ALTER TABLE profiles ADD CONSTRAINT internal_must_not_have_client_id
  CHECK (user_type != 'internal' OR client_id IS NULL);

ALTER TABLE profiles ADD CONSTRAINT external_must_have_client_id
  CHECK (user_type != 'external' OR client_id IS NOT NULL);

-- ============================================================
-- Steps 8-10: ALTER TABLE clients — add FK columns to profiles
-- These can only be added AFTER profiles.client_id exists (step 5)
-- to avoid deadlock on mutual FK resolution
-- ============================================================
ALTER TABLE clients ADD COLUMN gestor_id      uuid REFERENCES profiles(id);
ALTER TABLE clients ADD COLUMN social_media_id uuid REFERENCES profiles(id);
ALTER TABLE clients ADD COLUMN supervisor_id   uuid REFERENCES profiles(id);

-- ============================================================
-- knowledge_blocks
-- Hard delete (no deleted_at). block_type validated at DB level via CHECK.
-- ============================================================
CREATE TABLE knowledge_blocks (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid        NOT NULL REFERENCES organizations(id),
  client_id       uuid        NOT NULL REFERENCES clients(id),
  block_type      text        NOT NULL CHECK (block_type IN ('historia', 'diferenciais', 'publico', 'tom_de_voz', 'outros')),
  title           text,
  content         text,
  position        int         DEFAULT 0,
  created_at      timestamptz DEFAULT now(),
  updated_at      timestamptz DEFAULT now()
);

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON knowledge_blocks
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX ON knowledge_blocks (client_id);

-- ============================================================
-- client_credentials
-- Hard delete. password_encrypted is AES-256-GCM; key never stored here.
-- ============================================================
CREATE TABLE client_credentials (
  id                 uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id    uuid        NOT NULL REFERENCES organizations(id),
  client_id          uuid        NOT NULL REFERENCES clients(id),
  label              text        NOT NULL,
  username           text,
  password_encrypted text,
  notes              text,
  created_at         timestamptz DEFAULT now(),
  updated_at         timestamptz DEFAULT now()
);

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON client_credentials
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX ON client_credentials (client_id);

-- ============================================================
-- ad_integrations (schema only — UI in Module 7)
-- Hard delete. Tokens are AES-256-GCM encrypted.
-- ============================================================
CREATE TABLE ad_integrations (
  id                      uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id         uuid        NOT NULL REFERENCES organizations(id),
  client_id               uuid        NOT NULL REFERENCES clients(id),
  platform                text        NOT NULL CHECK (platform IN ('google_ads', 'meta')),
  account_id              text        NOT NULL,
  access_token_encrypted  text        NOT NULL,
  refresh_token_encrypted text        NOT NULL,
  token_expires_at        timestamptz,
  last_refreshed_at       timestamptz,
  created_at              timestamptz DEFAULT now(),
  updated_at              timestamptz DEFAULT now()
);

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON ad_integrations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================
-- RLS — clients
-- Internal users only. SELECT/UPDATE exclude soft-deleted rows.
-- INSERT: any internal. UPDATE: any internal (on non-deleted rows).
-- DELETE policy omitted — clients use soft delete only.
-- ============================================================
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;

CREATE POLICY "clients_internal_select"
  ON clients FOR SELECT
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND deleted_at IS NULL
  );

CREATE POLICY "clients_internal_insert"
  ON clients FOR INSERT
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "clients_internal_update"
  ON clients FOR UPDATE
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND deleted_at IS NULL
  )
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

-- ============================================================
-- RLS — knowledge_blocks (internal only; hard delete)
-- ============================================================
ALTER TABLE knowledge_blocks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "knowledge_blocks_internal_select"
  ON knowledge_blocks FOR SELECT
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "knowledge_blocks_internal_insert"
  ON knowledge_blocks FOR INSERT
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "knowledge_blocks_internal_update"
  ON knowledge_blocks FOR UPDATE
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  )
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "knowledge_blocks_internal_delete"
  ON knowledge_blocks FOR DELETE
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

-- ============================================================
-- RLS — client_credentials (internal only; hard delete)
-- ============================================================
ALTER TABLE client_credentials ENABLE ROW LEVEL SECURITY;

CREATE POLICY "client_credentials_internal_select"
  ON client_credentials FOR SELECT
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "client_credentials_internal_insert"
  ON client_credentials FOR INSERT
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "client_credentials_internal_update"
  ON client_credentials FOR UPDATE
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  )
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "client_credentials_internal_delete"
  ON client_credentials FOR DELETE
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

-- ============================================================
-- RLS — ad_integrations (internal only; hard delete)
-- ============================================================
ALTER TABLE ad_integrations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ad_integrations_internal_select"
  ON ad_integrations FOR SELECT
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "ad_integrations_internal_insert"
  ON ad_integrations FOR INSERT
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "ad_integrations_internal_update"
  ON ad_integrations FOR UPDATE
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  )
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "ad_integrations_internal_delete"
  ON ad_integrations FOR DELETE
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );
