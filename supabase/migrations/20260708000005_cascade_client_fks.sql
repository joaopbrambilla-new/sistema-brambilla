-- ============================================================
-- Cascade FKs from clients — enables hard delete of a client
-- and automatic cleanup of all dependent records.
--
-- CASCADE: registros filhos são apagados com o cliente
-- SET NULL: registros filhos mantidos mas FK zerada (campos nullable)
-- ============================================================

-- knowledge_blocks: CASCADE (sem sentido sem o cliente)
ALTER TABLE knowledge_blocks
  DROP CONSTRAINT knowledge_blocks_client_id_fkey,
  ADD CONSTRAINT knowledge_blocks_client_id_fkey
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;

-- client_credentials: CASCADE
ALTER TABLE client_credentials
  DROP CONSTRAINT client_credentials_client_id_fkey,
  ADD CONSTRAINT client_credentials_client_id_fkey
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;

-- cliente_anotacoes: CASCADE
ALTER TABLE cliente_anotacoes
  DROP CONSTRAINT cliente_anotacoes_client_id_fkey,
  ADD CONSTRAINT cliente_anotacoes_client_id_fkey
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;

-- ad_integrations: CASCADE
ALTER TABLE ad_integrations
  DROP CONSTRAINT ad_integrations_client_id_fkey,
  ADD CONSTRAINT ad_integrations_client_id_fkey
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;

-- creative_requests: CASCADE (comments cascade from creative_requests below)
ALTER TABLE creative_requests
  DROP CONSTRAINT creative_requests_client_id_fkey,
  ADD CONSTRAINT creative_requests_client_id_fkey
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;

-- pipelines: CASCADE (leads + stages cascade from pipelines below)
ALTER TABLE pipelines
  DROP CONSTRAINT pipelines_client_id_fkey,
  ADD CONSTRAINT pipelines_client_id_fkey
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;

-- profiles: CASCADE (external users sem cliente não têm acesso de qualquer forma)
ALTER TABLE profiles
  DROP CONSTRAINT profiles_client_id_fkey,
  ADD CONSTRAINT profiles_client_id_fkey
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;

-- tasks: SET NULL (histórico de tarefas preservado, client_id zerado)
ALTER TABLE tasks
  DROP CONSTRAINT tasks_client_id_fkey,
  ADD CONSTRAINT tasks_client_id_fkey
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL;

-- task_templates: SET NULL (templates org-wide preservados)
ALTER TABLE task_templates
  DROP CONSTRAINT task_templates_client_id_fkey,
  ADD CONSTRAINT task_templates_client_id_fkey
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL;

-- leads.converted_to_client_id: SET NULL (histórico do lead preservado)
ALTER TABLE leads
  DROP CONSTRAINT leads_converted_to_client_id_fkey,
  ADD CONSTRAINT leads_converted_to_client_id_fkey
    FOREIGN KEY (converted_to_client_id) REFERENCES clients(id) ON DELETE SET NULL;

-- ── Cascade chain: pipelines → leads/stages ──────────────────
ALTER TABLE leads
  DROP CONSTRAINT leads_pipeline_id_fkey,
  ADD CONSTRAINT leads_pipeline_id_fkey
    FOREIGN KEY (pipeline_id) REFERENCES pipelines(id) ON DELETE CASCADE;

ALTER TABLE pipeline_stages
  DROP CONSTRAINT pipeline_stages_pipeline_id_fkey,
  ADD CONSTRAINT pipeline_stages_pipeline_id_fkey
    FOREIGN KEY (pipeline_id) REFERENCES pipelines(id) ON DELETE CASCADE;

-- ── Cascade chain: leads → activities/reminders ──────────────
ALTER TABLE lead_activities
  DROP CONSTRAINT lead_activities_lead_id_fkey,
  ADD CONSTRAINT lead_activities_lead_id_fkey
    FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE;

ALTER TABLE lead_reminders
  DROP CONSTRAINT lead_reminders_lead_id_fkey,
  ADD CONSTRAINT lead_reminders_lead_id_fkey
    FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE;

-- ── Cascade chain: creative_requests → comments ──────────────
ALTER TABLE creative_request_comments
  DROP CONSTRAINT creative_request_comments_creative_request_id_fkey,
  ADD CONSTRAINT creative_request_comments_creative_request_id_fkey
    FOREIGN KEY (creative_request_id) REFERENCES creative_requests(id) ON DELETE CASCADE;
