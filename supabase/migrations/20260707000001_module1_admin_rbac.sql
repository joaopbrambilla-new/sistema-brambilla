-- ============================================================
-- MODULE 1: Admin + RBAC
-- organizations → audit_logs → profiles
-- set_updated_at() trigger function (used by all modules)
-- RLS for Module 1 tables only
-- ============================================================

-- ============================================================
-- 1. ORGANIZATIONS
-- ============================================================
CREATE TABLE organizations (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text        NOT NULL,
  slug       text        UNIQUE NOT NULL,
  plan       text        DEFAULT 'free',
  settings   jsonb       DEFAULT '{}',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- ============================================================
-- 2. AUDIT LOGS
-- actor_id is uuid without FK — audit records must outlive their actors.
-- Created before profiles to avoid circular dependency.
-- INSERT is service-role only (no user-level INSERT policy).
-- ============================================================
CREATE TABLE audit_logs (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid        NOT NULL REFERENCES organizations(id),
  actor_id        uuid,
  action          text        NOT NULL CHECK (action IN ('insert', 'update', 'delete')),
  table_name      text        NOT NULL,
  record_id       uuid        NOT NULL,
  diff            jsonb,
  created_at      timestamptz DEFAULT now()
);

CREATE INDEX ON audit_logs (organization_id, table_name, record_id);

-- ============================================================
-- 3. PROFILES
-- client_id column NOT included here — added via ALTER in Module 2
-- after the clients table exists.
-- INSERT is service-role only (invite flow via Server Action).
-- DELETE is service-role only (via auth.admin.deleteUser + CASCADE).
-- ============================================================
CREATE TABLE profiles (
  id              uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id uuid        NOT NULL REFERENCES organizations(id),
  user_type       text        NOT NULL CHECK (user_type IN ('internal', 'external')),
  role            text        CHECK (role IN ('admin_master', 'gestor', 'sdr', 'designer', 'editor')),
  full_name       text,
  avatar_url      text,
  phone           text,
  created_at      timestamptz DEFAULT now(),
  updated_at      timestamptz DEFAULT now(),
  CONSTRAINT internal_must_have_role
    CHECK (user_type != 'internal' OR role IS NOT NULL),
  CONSTRAINT external_must_not_have_role
    CHECK (user_type != 'external' OR role IS NULL)
);

-- ============================================================
-- 4. set_updated_at() — shared trigger function (created once here;
-- each module adds its own trigger on each new table)
-- ============================================================
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON organizations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================
-- 5. RLS — organizations
-- Internal users only; each org sees only itself.
-- Externals never access this table.
-- ============================================================
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "org_internal_select"
  ON organizations FOR SELECT
  USING (
    id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

-- ============================================================
-- 6. RLS — profiles
-- SELECT: any internal sees all internal profiles of the org;
--         admin_master also sees external profiles.
-- UPDATE: admin_master can update any profile of the org;
--         any internal can update their own profile.
-- INSERT / DELETE: service role only (no user-level policies).
-- ============================================================
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "profiles_internal_select"
  ON profiles FOR SELECT
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND (
      user_type = 'internal'
      OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin_master'
    )
  );

CREATE POLICY "profiles_internal_update"
  ON profiles FOR UPDATE
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND (
      (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin_master'
      OR id = auth.uid()
    )
  )
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND (
      (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin_master'
      OR id = auth.uid()
    )
  );

-- ============================================================
-- 7. RLS — audit_logs
-- Internal read-only; INSERT via service role only.
-- ============================================================
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "audit_logs_internal_select"
  ON audit_logs FOR SELECT
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

-- ============================================================
-- SEED: create the Brambilla Digital organization
-- Run this ONCE after the migration to create the initial org.
-- Copy the returned UUID — it becomes your organization_id.
-- ============================================================
-- INSERT INTO organizations (name, slug)
-- VALUES ('Brambilla Digital', 'brambilla-digital')
-- RETURNING id;
