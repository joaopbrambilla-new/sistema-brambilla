-- ============================================================
-- Module 2 — Feed de anotações livres por cliente
-- Append-only (sem UPDATE/DELETE policies). Cada registro é
-- imutável: autor, texto e timestamp fixos na criação.
-- RLS: leitura e escrita restritas a usuários internos da mesma org.
-- ============================================================

CREATE TABLE cliente_anotacoes (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid        NOT NULL REFERENCES organizations(id),
  client_id       uuid        NOT NULL REFERENCES clients(id),
  autor_id        uuid        NOT NULL REFERENCES profiles(id),
  texto           text        NOT NULL CHECK (char_length(trim(texto)) > 0),
  created_at      timestamptz DEFAULT now()
);

CREATE INDEX ON cliente_anotacoes (organization_id, client_id, created_at DESC);

ALTER TABLE cliente_anotacoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "anotacoes_internal_select"
  ON cliente_anotacoes FOR SELECT
  USING (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  );

CREATE POLICY "anotacoes_internal_insert"
  ON cliente_anotacoes FOR INSERT
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND autor_id = auth.uid()
  );
