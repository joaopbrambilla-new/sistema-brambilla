-- supabase/migrations/20260707000004_module3_crm_kanban.sql
-- ============================================================
-- MODULE 3: CRM Kanban
-- Fix audit_logs → pipelines → pipeline_stages → leads →
-- lead_activities → lead_reminders → webhook_events
-- ALTER TABLE clients ADD COLUMN converted_from_lead_id (step 12)
-- ============================================================

-- ============================================================
-- 0. FIX audit_logs.action CHECK (add 'read' — already in TS type)
-- ============================================================
ALTER TABLE audit_logs DROP CONSTRAINT IF EXISTS audit_logs_action_check;
ALTER TABLE audit_logs ADD CONSTRAINT audit_logs_action_check
  CHECK (action IN ('insert', 'update', 'delete', 'read'));

-- ============================================================
-- 1. PIPELINES
-- ============================================================
CREATE TABLE pipelines (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid        NOT NULL REFERENCES organizations(id),
  client_id       uuid        REFERENCES clients(id),
  name            text        NOT NULL,
  is_default      boolean     DEFAULT false,
  created_at      timestamptz DEFAULT now(),
  updated_at      timestamptz DEFAULT now()
);

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON pipelines
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- One default pipeline per agency funnel (client_id IS NULL)
CREATE UNIQUE INDEX ON pipelines (organization_id)
  WHERE is_default = true AND client_id IS NULL;
-- One default pipeline per client
CREATE UNIQUE INDEX ON pipelines (organization_id, client_id)
  WHERE is_default = true AND client_id IS NOT NULL;

-- ============================================================
-- 2. PIPELINE_STAGES (no organization_id — inherits via pipeline_id)
-- ============================================================
CREATE TABLE pipeline_stages (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  pipeline_id uuid        NOT NULL REFERENCES pipelines(id) ON DELETE CASCADE,
  name        text        NOT NULL,
  position    int         NOT NULL,
  color       text        DEFAULT '#6366f1',
  created_at  timestamptz DEFAULT now(),
  updated_at  timestamptz DEFAULT now()
);

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON pipeline_stages
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX ON pipeline_stages (pipeline_id);

-- ============================================================
-- 3. LEADS (soft delete)
-- ============================================================
CREATE TABLE leads (
  id                     uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id        uuid        NOT NULL REFERENCES organizations(id),
  pipeline_id            uuid        NOT NULL REFERENCES pipelines(id),
  stage_id               uuid        NOT NULL REFERENCES pipeline_stages(id),
  name                   text        NOT NULL,
  email                  text,
  phone                  text,
  source                 text        CHECK (source IN ('meta_lead_ads', 'google_ads', 'manual')),
  campaign_id            text,
  ad_platform            text        CHECK (ad_platform IN ('meta', 'google')),
  custom_fields          jsonb       DEFAULT '{}',
  conversion_status      text        DEFAULT 'none'
    CHECK (conversion_status IN ('none', 'pending_review', 'converted')),
  converted_to_client_id uuid        REFERENCES clients(id),
  deleted_at             timestamptz,
  created_at             timestamptz DEFAULT now(),
  updated_at             timestamptz DEFAULT now()
);

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON leads
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX ON leads (pipeline_id, stage_id);
CREATE INDEX ON leads (organization_id);

-- ============================================================
-- 4. LEAD_ACTIVITIES (append-only)
-- ============================================================
CREATE TABLE lead_activities (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid        NOT NULL REFERENCES organizations(id),
  lead_id         uuid        NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  activity_type   text        NOT NULL
    CHECK (activity_type IN ('stage_change', 'note', 'call', 'whatsapp')),
  from_stage_id   uuid        REFERENCES pipeline_stages(id),
  to_stage_id     uuid        REFERENCES pipeline_stages(id),
  body            text,
  created_by      uuid        REFERENCES profiles(id),
  created_at      timestamptz DEFAULT now(),
  CONSTRAINT stage_change_requires_stages CHECK (
    activity_type != 'stage_change'
    OR (from_stage_id IS NOT NULL AND to_stage_id IS NOT NULL)
  )
);

CREATE INDEX ON lead_activities (lead_id);

-- ============================================================
-- 5. LEAD_REMINDERS
-- ============================================================
CREATE TABLE lead_reminders (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid        NOT NULL REFERENCES organizations(id),
  lead_id         uuid        NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  scheduled_at    timestamptz NOT NULL,
  message         text        NOT NULL,
  sent            boolean     DEFAULT false,
  sent_at         timestamptz,
  created_by      uuid        REFERENCES profiles(id),
  created_at      timestamptz DEFAULT now(),
  updated_at      timestamptz DEFAULT now(),
  CONSTRAINT sent_at_required_when_sent CHECK (sent = false OR sent_at IS NOT NULL)
);

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON lead_reminders
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX ON lead_reminders (scheduled_at, sent);

-- ============================================================
-- 6. WEBHOOK_EVENTS (append-only, idempotency log)
-- ============================================================
CREATE TABLE webhook_events (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid        NOT NULL REFERENCES organizations(id),
  source          text        NOT NULL CHECK (source IN ('meta', 'google', 'make')),
  external_id     text        NOT NULL,
  payload         jsonb,
  created_at      timestamptz DEFAULT now(),
  UNIQUE (organization_id, source, external_id)
);

CREATE INDEX ON webhook_events (organization_id);

-- ============================================================
-- 7. STEP 12: clients.converted_from_lead_id (leads now exists)
-- ============================================================
ALTER TABLE clients
  ADD COLUMN converted_from_lead_id uuid REFERENCES leads(id);

-- ============================================================
-- 8. RLS — pipelines
-- Internal: full CRUD on own org; External: SELECT own client_id only
-- ============================================================
ALTER TABLE pipelines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "pipelines_internal_select"
  ON pipelines FOR SELECT
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "pipelines_external_select"
  ON pipelines FOR SELECT
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'external'
    AND client_id = (auth.jwt() -> 'app_metadata' ->> 'client_id')::uuid
  );

CREATE POLICY "pipelines_internal_insert"
  ON pipelines FOR INSERT
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "pipelines_internal_update"
  ON pipelines FOR UPDATE
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  )
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "pipelines_internal_delete"
  ON pipelines FOR DELETE
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

-- ============================================================
-- 9. RLS — pipeline_stages (subquery on pipeline_id)
-- ============================================================
ALTER TABLE pipeline_stages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "pipeline_stages_internal_select"
  ON pipeline_stages FOR SELECT
  USING (
    (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND pipeline_id IN (
      SELECT id FROM pipelines
      WHERE organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    )
  );

CREATE POLICY "pipeline_stages_external_select"
  ON pipeline_stages FOR SELECT
  USING (
    (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'external'
    AND pipeline_id IN (
      SELECT id FROM pipelines
      WHERE organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
        AND client_id = (auth.jwt() -> 'app_metadata' ->> 'client_id')::uuid
    )
  );

CREATE POLICY "pipeline_stages_internal_insert"
  ON pipeline_stages FOR INSERT
  WITH CHECK (
    (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND pipeline_id IN (
      SELECT id FROM pipelines
      WHERE organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    )
  );

CREATE POLICY "pipeline_stages_internal_update"
  ON pipeline_stages FOR UPDATE
  USING (
    (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND pipeline_id IN (
      SELECT id FROM pipelines
      WHERE organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    )
  )
  WITH CHECK (
    (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND pipeline_id IN (
      SELECT id FROM pipelines
      WHERE organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    )
  );

CREATE POLICY "pipeline_stages_internal_delete"
  ON pipeline_stages FOR DELETE
  USING (
    (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND pipeline_id IN (
      SELECT id FROM pipelines
      WHERE organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    )
  );

-- ============================================================
-- 10. RLS — leads (soft delete; internal full CRUD; external read-only)
-- ============================================================
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "leads_internal_select"
  ON leads FOR SELECT
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND deleted_at IS NULL
  );

CREATE POLICY "leads_external_select"
  ON leads FOR SELECT
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'external'
    AND deleted_at IS NULL
    AND pipeline_id IN (
      SELECT id FROM pipelines
      WHERE organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
        AND client_id = (auth.jwt() -> 'app_metadata' ->> 'client_id')::uuid
    )
  );

CREATE POLICY "leads_internal_insert"
  ON leads FOR INSERT
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "leads_internal_update"
  ON leads FOR UPDATE
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND deleted_at IS NULL
  )
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "leads_internal_delete"
  ON leads FOR DELETE
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND deleted_at IS NULL
  );

-- ============================================================
-- 11. RLS — lead_activities (append-only; internal INSERT + SELECT; external SELECT)
-- ============================================================
ALTER TABLE lead_activities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "lead_activities_internal_select"
  ON lead_activities FOR SELECT
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "lead_activities_external_select"
  ON lead_activities FOR SELECT
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'external'
    AND lead_id IN (
      SELECT id FROM leads
      WHERE deleted_at IS NULL
        AND organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
        AND pipeline_id IN (
          SELECT id FROM pipelines
          WHERE organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
            AND client_id = (auth.jwt() -> 'app_metadata' ->> 'client_id')::uuid
        )
    )
  );

CREATE POLICY "lead_activities_internal_insert"
  ON lead_activities FOR INSERT
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

-- ============================================================
-- 12. RLS — lead_reminders (internal only)
-- ============================================================
ALTER TABLE lead_reminders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "lead_reminders_internal_select"
  ON lead_reminders FOR SELECT
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "lead_reminders_internal_insert"
  ON lead_reminders FOR INSERT
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "lead_reminders_internal_delete"
  ON lead_reminders FOR DELETE
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

-- ============================================================
-- 13. RLS — webhook_events (internal SELECT only; INSERT via service role)
-- ============================================================
ALTER TABLE webhook_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "webhook_events_internal_select"
  ON webhook_events FOR SELECT
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );
