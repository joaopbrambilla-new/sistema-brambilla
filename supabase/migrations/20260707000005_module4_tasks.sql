-- supabase/migrations/20260707000005_module4_tasks.sql
-- ============================================================
-- MODULE 4: Tarefas
-- task_templates → tasks → pg_cron recurring scheduler
-- ============================================================

-- ============================================================
-- 1. TASK_TEMPLATES
-- ============================================================
CREATE TABLE task_templates (
  id                   uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id      uuid        NOT NULL REFERENCES organizations(id),
  client_id            uuid        REFERENCES clients(id),
  title                text        NOT NULL,
  description          text,
  trigger_type         text        NOT NULL
    CHECK (trigger_type IN ('client_created', 'manual', 'recurring')),
  recurrence_interval  text
    CHECK (recurrence_interval IN ('daily', 'weekly', 'monthly')),
  assigned_role        text
    CHECK (assigned_role IN ('admin_master', 'gestor', 'sdr', 'designer', 'editor')),
  due_offset_days      int         NOT NULL DEFAULT 0,
  position             int         NOT NULL DEFAULT 0,
  created_at           timestamptz DEFAULT now(),
  updated_at           timestamptz DEFAULT now(),
  CONSTRAINT recurring_requires_interval CHECK (
    trigger_type != 'recurring' OR recurrence_interval IS NOT NULL
  )
);

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON task_templates
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX ON task_templates (organization_id, trigger_type);

-- ============================================================
-- 2. TASKS
-- ============================================================
CREATE TABLE tasks (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid        NOT NULL REFERENCES organizations(id),
  client_id       uuid        REFERENCES clients(id),
  template_id     uuid        REFERENCES task_templates(id),
  title           text        NOT NULL,
  description     text,
  status          text        NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'in_progress', 'done', 'cancelled')),
  assigned_to     uuid        REFERENCES profiles(id),
  due_date        date,
  completed_at    timestamptz,
  created_by      uuid        REFERENCES profiles(id),
  deleted_at      timestamptz,
  created_at      timestamptz DEFAULT now(),
  updated_at      timestamptz DEFAULT now(),
  CONSTRAINT completed_at_requires_done CHECK (
    completed_at IS NULL OR status = 'done'
  )
);

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON tasks
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX ON tasks (organization_id, status) WHERE deleted_at IS NULL;
CREATE INDEX ON tasks (organization_id, client_id) WHERE deleted_at IS NULL;
CREATE INDEX ON tasks (organization_id, assigned_to) WHERE deleted_at IS NULL;
CREATE INDEX ON tasks (template_id) WHERE deleted_at IS NULL;

-- ============================================================
-- 3. RLS — task_templates (internal only)
-- ============================================================
ALTER TABLE task_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "task_templates_internal_select"
  ON task_templates FOR SELECT
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "task_templates_internal_insert"
  ON task_templates FOR INSERT
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "task_templates_internal_update"
  ON task_templates FOR UPDATE
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  )
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "task_templates_internal_delete"
  ON task_templates FOR DELETE
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

-- ============================================================
-- 4. RLS — tasks (internal only, soft delete)
-- ============================================================
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "tasks_internal_select"
  ON tasks FOR SELECT
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND deleted_at IS NULL
  );

CREATE POLICY "tasks_internal_insert"
  ON tasks FOR INSERT
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "tasks_internal_update"
  ON tasks FOR UPDATE
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND deleted_at IS NULL
  )
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "tasks_internal_delete"
  ON tasks FOR DELETE
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND deleted_at IS NULL
  );

-- ============================================================
-- 5. RECURRING TASK SCHEDULER (pg_cron)
-- IMPORTANT: Enable pg_cron extension first via Supabase Dashboard
-- Database → Extensions → pg_cron → Enable
-- ============================================================

CREATE OR REPLACE FUNCTION create_recurring_tasks()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  tmpl      RECORD;
  last_date date;
  do_create boolean;
BEGIN
  -- Cross-org by design: SECURITY DEFINER bypasses RLS so all orgs are processed
  FOR tmpl IN
    SELECT * FROM task_templates
    WHERE trigger_type = 'recurring'
      AND recurrence_interval IS NOT NULL
  LOOP
    SELECT MAX(created_at::date) INTO last_date
    FROM tasks
    WHERE template_id = tmpl.id
      AND deleted_at IS NULL;

    do_create := false;

    IF last_date IS NULL THEN
      do_create := true;
    ELSIF tmpl.recurrence_interval = 'daily' THEN
      do_create := last_date < CURRENT_DATE;
    ELSIF tmpl.recurrence_interval = 'weekly' THEN
      do_create := last_date <= CURRENT_DATE - INTERVAL '7 days';
    ELSIF tmpl.recurrence_interval = 'monthly' THEN
      do_create := last_date <= CURRENT_DATE - INTERVAL '30 days';
    END IF;

    IF do_create THEN
      INSERT INTO tasks (
        organization_id,
        client_id,
        template_id,
        title,
        description,
        status,
        due_date,
        created_by
      ) VALUES (
        tmpl.organization_id,
        tmpl.client_id,
        tmpl.id,
        tmpl.title,
        tmpl.description,
        'pending',
        CURRENT_DATE + tmpl.due_offset_days,
        NULL
      );
    END IF;
  END LOOP;
END;
$$;

-- Schedule to run daily at 08:00 UTC
-- Requires pg_cron extension to be enabled
DO $$
BEGIN
  -- Unschedule first to make this idempotent on re-apply
  BEGIN
    PERFORM cron.unschedule('create-recurring-tasks');
  EXCEPTION WHEN OTHERS THEN
    NULL; -- job didn't exist yet, that's fine
  END;

  PERFORM cron.schedule(
    'create-recurring-tasks',
    '0 8 * * *',
    $cmd$ SELECT create_recurring_tasks(); $cmd$
  );
EXCEPTION WHEN undefined_schema THEN
  RAISE NOTICE 'pg_cron not enabled. Enable it in Supabase Dashboard then run: SELECT cron.schedule(''create-recurring-tasks'', ''0 8 * * *'', ''SELECT create_recurring_tasks();'');';
END;
$$;
