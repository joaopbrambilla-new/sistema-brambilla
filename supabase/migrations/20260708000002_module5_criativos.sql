-- supabase/migrations/20260708000002_module5_criativos.sql
-- ============================================================
-- MODULE 5: Gestão de Criativos
-- creative_requests → creative_request_comments → Storage
-- ============================================================

-- ============================================================
-- 1. CREATIVE_REQUESTS
-- ============================================================
CREATE TABLE creative_requests (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid        NOT NULL REFERENCES organizations(id),
  client_id        uuid        NOT NULL REFERENCES clients(id),
  requested_by     uuid        REFERENCES profiles(id),
  assigned_to      uuid        REFERENCES profiles(id),
  request_type     text        NOT NULL
    CHECK (request_type IN ('image', 'video', 'site')),
  title            text        NOT NULL,
  brief            text,
  ai_generated     boolean     NOT NULL DEFAULT false,
  status           text        NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'requested', 'in_progress', 'review', 'done', 'cancelled')),
  attachments      jsonb       NOT NULL DEFAULT '[]',
  revision_count   int         NOT NULL DEFAULT 0,
  deleted_at       timestamptz,
  created_at       timestamptz DEFAULT now(),
  updated_at       timestamptz DEFAULT now()
);

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON creative_requests
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX ON creative_requests (organization_id, status) WHERE deleted_at IS NULL;
CREATE INDEX ON creative_requests (organization_id, client_id) WHERE deleted_at IS NULL;
CREATE INDEX ON creative_requests (organization_id, assigned_to) WHERE deleted_at IS NULL;

-- ============================================================
-- 2. CREATIVE_REQUEST_COMMENTS (immutable — append-only)
-- ============================================================
CREATE TABLE creative_request_comments (
  id                   uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id      uuid        NOT NULL REFERENCES organizations(id),
  creative_request_id  uuid        NOT NULL REFERENCES creative_requests(id) ON DELETE CASCADE,
  author_id            uuid        REFERENCES profiles(id),
  body                 text        NOT NULL,
  created_at           timestamptz DEFAULT now()
);

CREATE INDEX ON creative_request_comments (creative_request_id, created_at);

-- ============================================================
-- 3. RLS — creative_requests (internal only, soft-delete aware)
-- ============================================================
ALTER TABLE creative_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "creative_requests_internal_select"
  ON creative_requests FOR SELECT
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND deleted_at IS NULL
  );

CREATE POLICY "creative_requests_internal_insert"
  ON creative_requests FOR INSERT
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "creative_requests_internal_update"
  ON creative_requests FOR UPDATE
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND deleted_at IS NULL
  )
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "creative_requests_internal_delete"
  ON creative_requests FOR DELETE
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND deleted_at IS NULL
  );

-- ============================================================
-- 4. RLS — creative_request_comments (internal only)
-- ============================================================
ALTER TABLE creative_request_comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "comments_internal_select"
  ON creative_request_comments FOR SELECT
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "comments_internal_insert"
  ON creative_request_comments FOR INSERT
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

-- ============================================================
-- 5. STORAGE BUCKET + RLS
-- ============================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'criativos',
  'criativos',
  false,
  20971520,
  ARRAY[
    'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml',
    'video/mp4', 'video/quicktime', 'video/webm',
    'application/pdf', 'application/zip',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ]
) ON CONFLICT (id) DO NOTHING;

-- Storage RLS: internal users access only their org's folder (first path segment = organization_id)
CREATE POLICY "criativos_internal_select"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'criativos'
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND (storage.foldername(name))[1] = (auth.jwt() -> 'app_metadata' ->> 'organization_id')
  );

CREATE POLICY "criativos_internal_insert"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'criativos'
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND (storage.foldername(name))[1] = (auth.jwt() -> 'app_metadata' ->> 'organization_id')
  );

CREATE POLICY "criativos_internal_delete"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'criativos'
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND (storage.foldername(name))[1] = (auth.jwt() -> 'app_metadata' ->> 'organization_id')
  );
