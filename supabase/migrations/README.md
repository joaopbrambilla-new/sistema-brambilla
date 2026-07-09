# Supabase Migrations — Notas Operacionais

## Lock de aplicação

Migrations são aplicadas em ordem alfabética (timestamp). Uma migration só é
considerada aplicada quando registrada em `supabase_migrations.schema_migrations`.
Aplicar duas migrations com o mesmo prefixo `YYYYMMDDHHMMSS` em ambientes
diferentes gera divergência silenciosa — sempre gerar via
`supabase migration new <nome>` para garantir timestamp único.

## Idempotência

- `raw_leads` tem `UNIQUE (organization_id, source, external_id)` (migration
  `20260709000002_raw_leads_idempotency.sql`). Reentregas do mesmo webhook com
  `external_id` conhecido retornam `200 { duplicate: true }` sem duplicar lead.
- Sínteses locais usam `local_<uuid>` como `external_id`, então cada payload
  sem `external_id` gera raw_lead novo (não é idempotente por design).

## Ordem sensível

- `20260709000001_module9_configuracoes.sql` cria `raw_leads.status` e
  `raw_leads.error_message` via `CREATE TABLE IF NOT EXISTS` (a tabela já
  existe do Módulo 3). Se recriar do zero, as colunas devem existir antes de
  `20260709000002` criar o índice.

## Segurança

- Todas as tabelas em `public` têm RLS habilitado. Tabelas sem policy
  (`raw_leads`, por exemplo) são acessíveis somente via service_role
  (admin client) — comportamento intencional para dados de webhook brutos.
- Segredos em `org_secrets.value_encrypted` são AES-256-GCM
  (`src/lib/crypto.ts`). Descriptografar apenas em Server Actions/routes
  autenticadas via `getOrgSecret` (`src/lib/org-secrets.ts`).
