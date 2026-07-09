-- ============================================================
-- Module 2 — Novos campos em clients
-- Adicionados: situacao_operacional, risco_nivel, risco_motivo,
--              forma_pagamento, whatsapp_leads, link_site,
--              verba_google, verba_meta, link_conta_google, link_conta_meta
-- RLS: herdado das policies existentes em clients (org-scoped SELECT/INSERT/UPDATE)
-- ============================================================

CREATE TYPE client_situacao_operacional AS ENUM ('rodando', 'pausado');
CREATE TYPE client_risco_nivel          AS ENUM ('baixo', 'atencao', 'problema', 'sem_vendas');
CREATE TYPE client_forma_pagamento      AS ENUM ('cartao_credito', 'boleto_pix');

ALTER TABLE clients
  ADD COLUMN situacao_operacional client_situacao_operacional NOT NULL DEFAULT 'rodando',
  ADD COLUMN risco_nivel          client_risco_nivel,
  ADD COLUMN risco_motivo         text,
  ADD COLUMN forma_pagamento      client_forma_pagamento,
  ADD COLUMN whatsapp_leads       text,
  ADD COLUMN link_site            text,
  ADD COLUMN verba_google         numeric,
  ADD COLUMN verba_meta           numeric,
  ADD COLUMN link_conta_google    text,
  ADD COLUMN link_conta_meta      text;
