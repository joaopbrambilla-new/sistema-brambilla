# Design: Sistema Operacional Brambilla Digital

**Data:** 2026-07-07  
**Status:** Aprovado  
**Projeto:** Sistema operacional interno para agência de tráfego pago

---

## Visão geral

Sistema operacional interno da Brambilla Digital para substituir ClickUp e Reportei, centralizar a operação e, futuramente, ser vendido como SaaS para outras agências. Construção incremental — um módulo por vez.

**Stack:** Next.js 14+ (App Router) + Supabase Cloud (gratuito) + TypeScript  
**Hospedagem:** App Next.js em container Docker no EasyPanel (VPS); banco/auth/storage no Supabase Cloud

---

## Estrutura do projeto Next.js

```
src/
├── app/
│   ├── (auth)/               # login, convite por token
│   │   ├── login/
│   │   └── invite/[token]/
│   ├── (internal)/           # equipe interna da agência
│   │   ├── layout.tsx
│   │   ├── dashboard/
│   │   ├── clientes/
│   │   ├── crm/
│   │   ├── tarefas/
│   │   ├── criativos/
│   │   ├── relatorios/
│   │   └── admin/
│   └── (external)/           # portal do cliente final
│       ├── layout.tsx
│       ├── pipeline/
│       └── leads/
├── middleware.ts              # proteção de rotas + redirect por user_type
├── components/
├── lib/
│   └── supabase/
│       ├── client.ts         # browser client
│       ├── server.ts         # server client (Server Components/Actions)
│       └── middleware.ts     # middleware client
├── hooks/
└── types/
```

O `middleware.ts` lê o JWT em cada request, extrai `user_type` do `app_metadata` e redireciona:
- `internal` → `(internal)/`
- `external` → `(external)/`

Nenhuma rota interna é acessível por usuário externo — bloqueio em nível de middleware, antes de qualquer query ao banco.

---

## Multi-tenancy

Toda tabela nasce com `organization_id uuid NOT NULL REFERENCES organizations(id)`. RLS em todas as tabelas, sem exceção. Hoje existe uma organização (Brambilla Digital); no futuro cada cliente do SaaS será uma organização separada.

**Exceção documentada:** `pipeline_stages` não tem `organization_id` direto. O isolamento de tenant é herdado via `pipeline_id → pipelines.organization_id`. Isso é intencional — estágios só existem dentro de um pipeline, e o pipeline carrega o `organization_id`. A RLS de `pipeline_stages` usa subquery em vez de comparação direta de coluna.

---

## Autenticação e identidade

### Estratégia: JWT + `app_metadata`

`user_type`, `organization_id`, `role` e `client_id` ficam no `app_metadata` do Supabase Auth. Esses campos entram automaticamente no JWT — as políticas RLS os leem diretamente, sem round-trip extra ao banco.

```json
// Usuário interno (equipe)
{
  "user_type": "internal",
  "organization_id": "uuid-org",
  "role": "gestor"
}

// Usuário externo (cliente final)
{
  "user_type": "external",
  "organization_id": "uuid-org",
  "client_id": "uuid-cliente"
}
```

O `app_metadata` é gravado via Supabase Admin API (service role key), somente em Server Actions — nunca exposto ao cliente.

**Papéis internos:** `admin_master`, `gestor`, `sdr`, `designer`, `editor`

**Troca de papel:** ao alterar o papel de um usuário no admin, invalidar sessão via Admin API (`auth.admin.signOut`) para forçar re-login e emissão de novo token.

---

## Modelo de dados

### `organizations`
```sql
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
name text NOT NULL,
slug text UNIQUE NOT NULL,
plan text DEFAULT 'free',
settings jsonb DEFAULT '{}',
created_at timestamptz DEFAULT now(),
updated_at timestamptz DEFAULT now()
```

### `profiles`
```sql
-- Criado no Módulo 1 (sem client_id — FK para clients adicionada via ALTER no Módulo 2)
id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
organization_id uuid NOT NULL REFERENCES organizations(id),
user_type text NOT NULL CHECK (user_type IN ('internal', 'external')),
role text CHECK (role IN ('admin_master', 'gestor', 'sdr', 'designer', 'editor')),
full_name text,
avatar_url text,
phone text,                    -- PII: protegido por RLS, não criptografado em repouso
created_at timestamptz DEFAULT now(),
updated_at timestamptz DEFAULT now(),
CONSTRAINT internal_must_have_role CHECK (user_type != 'internal' OR role IS NOT NULL),
CONSTRAINT external_must_not_have_role CHECK (user_type != 'external' OR role IS NULL)
```
> `client_id` adicionado via `ALTER TABLE profiles ADD COLUMN client_id uuid REFERENCES clients(id)` no Módulo 2, após a tabela `clients` ser criada. As constraints `internal_must_not_have_client_id` e `external_must_have_client_id` também são adicionadas nesse ALTER.

### `clients`
```sql
-- ⚠️  CREATE TABLE inclui apenas as colunas abaixo.
-- As colunas marcadas [ALTER] são adicionadas depois via ALTER TABLE (ver "Nota de implementação SQL").
-- Rodar o bloco abaixo inteiro como CREATE TABLE vai falhar — profiles e leads ainda não existem.

id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
organization_id uuid NOT NULL REFERENCES organizations(id),
name text NOT NULL,
status text DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
media_budget numeric,
platforms text[],              -- ex: ['meta', 'google', 'tiktok'] — validação no lado da aplicação
account_links jsonb DEFAULT '{}',  -- armazenar apenas IDs de conta (ex: Business Manager ID), nunca tokens/senhas
has_external_crm boolean DEFAULT false,
gestor_id uuid,                -- [ALTER Módulo 2 passo 10] REFERENCES profiles(id)
social_media_id uuid,          -- [ALTER Módulo 2 passo 11] REFERENCES profiles(id)
supervisor_id uuid,            -- [ALTER Módulo 2 passo 12] REFERENCES profiles(id)
converted_from_lead_id uuid,   -- [ALTER Módulo 3 passo 9]  REFERENCES leads(id)
deleted_at timestamptz,
created_at timestamptz DEFAULT now(),
updated_at timestamptz DEFAULT now()
```

### `knowledge_blocks`
```sql
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
organization_id uuid NOT NULL REFERENCES organizations(id),
client_id uuid NOT NULL REFERENCES clients(id),
block_type text NOT NULL CHECK (block_type IN ('historia', 'diferenciais', 'publico', 'tom_de_voz', 'outros')),
title text,
content text,
position int DEFAULT 0,
created_at timestamptz DEFAULT now(),
updated_at timestamptz DEFAULT now()
```

### `client_credentials`
```sql
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
organization_id uuid NOT NULL REFERENCES organizations(id),
client_id uuid NOT NULL REFERENCES clients(id),
label text NOT NULL,
username text,
password_encrypted text,  -- AES-256, chave em variável de ambiente
notes text,
created_at timestamptz DEFAULT now(),
updated_at timestamptz DEFAULT now()
```

### `pipelines`
```sql
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
organization_id uuid NOT NULL REFERENCES organizations(id),
client_id uuid REFERENCES clients(id),  -- NULL = funil da agência
name text NOT NULL,
is_default boolean DEFAULT false,
created_at timestamptz DEFAULT now(),
updated_at timestamptz DEFAULT now()
```
> Hard delete permitido — pipelines só são removidos quando vazios. Sem `deleted_at`.
> O FK `leads.stage_id REFERENCES pipeline_stages(id)` é `NO ACTION` — o banco impedirá a deleção de um pipeline com leads existentes. A aplicação deve verificar se o pipeline está vazio antes de tentar deletar.

### `pipeline_stages`
```sql
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
pipeline_id uuid NOT NULL REFERENCES pipelines(id) ON DELETE CASCADE,
name text NOT NULL,
position int NOT NULL,
color text DEFAULT '#6366f1',
created_at timestamptz DEFAULT now(),
updated_at timestamptz DEFAULT now()
```
> Exceção ao invariante de multi-tenancy: sem `organization_id` direto. Isolamento herdado via `pipeline_id → pipelines.organization_id`. Ver seção Multi-tenancy.

### `leads`
```sql
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
organization_id uuid NOT NULL REFERENCES organizations(id),
pipeline_id uuid NOT NULL REFERENCES pipelines(id),
stage_id uuid NOT NULL REFERENCES pipeline_stages(id),
name text NOT NULL,
email text,
phone text,
source text,            -- 'meta_lead_ads', 'google_ads', 'manual'
campaign_id text,       -- ID externo da campanha (para cruzar com relatórios)
ad_platform text,       -- 'meta', 'google'
custom_fields jsonb DEFAULT '{}',
conversion_status text DEFAULT 'none'
  CHECK (conversion_status IN ('none', 'pending_review', 'converted')),
converted_to_client_id uuid REFERENCES clients(id),
deleted_at timestamptz,
created_at timestamptz DEFAULT now(),
updated_at timestamptz DEFAULT now()
```

### `task_templates`
```sql
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
organization_id uuid NOT NULL REFERENCES organizations(id),
name text NOT NULL,
trigger_type text NOT NULL CHECK (trigger_type IN ('client_created', 'manual', 'recurring')),
recurrence text CHECK (recurrence IN ('daily', 'weekly', 'monthly')),
CONSTRAINT recurring_requires_recurrence CHECK (trigger_type != 'recurring' OR recurrence IS NOT NULL),
CONSTRAINT recurrence_only_when_recurring CHECK (trigger_type = 'recurring' OR recurrence IS NULL),
title_template text NOT NULL,
description_template text,
default_assignee_role text,
due_days_offset int DEFAULT 0,
position int DEFAULT 0,
created_at timestamptz DEFAULT now(),
updated_at timestamptz DEFAULT now()
```

### `tasks`
```sql
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
organization_id uuid NOT NULL REFERENCES organizations(id),
client_id uuid REFERENCES clients(id),
template_id uuid REFERENCES task_templates(id),
assigned_to uuid REFERENCES profiles(id),
title text NOT NULL,
description text,
status text DEFAULT 'pending'
  CHECK (status IN ('pending', 'in_progress', 'done', 'cancelled')),
due_date date,
deleted_at timestamptz,
created_at timestamptz DEFAULT now(),
updated_at timestamptz DEFAULT now()
```

### `creative_requests`
```sql
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
organization_id uuid NOT NULL REFERENCES organizations(id),
client_id uuid NOT NULL REFERENCES clients(id),
requested_by uuid REFERENCES profiles(id),
assigned_to uuid REFERENCES profiles(id),
request_type text NOT NULL CHECK (request_type IN ('image', 'video', 'site')),
title text NOT NULL,
brief text,
ai_generated boolean DEFAULT false,
status text DEFAULT 'draft'
  CHECK (status IN ('draft', 'requested', 'in_progress', 'review', 'done', 'cancelled')),
attachments jsonb DEFAULT '[]',  -- [{"storage_path": "...", "filename": "...", "size": 0}]
revision_count int DEFAULT 0,
deleted_at timestamptz,
created_at timestamptz DEFAULT now(),
updated_at timestamptz DEFAULT now()
```

### `creative_request_comments`
```sql
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
organization_id uuid NOT NULL REFERENCES organizations(id),
creative_request_id uuid NOT NULL REFERENCES creative_requests(id) ON DELETE CASCADE,
author_id uuid REFERENCES profiles(id),
body text NOT NULL,
created_at timestamptz DEFAULT now()
```
> Imutável por design — comentários de revisão não podem ser editados. Sem `updated_at`.
> O `ON DELETE CASCADE` só dispara em hard delete de `creative_requests`. Como `creative_requests` usa soft delete (`deleted_at`), comentários de pedidos soft-deletados permanecem fisicamente. Queries de comentários DEVEM fazer JOIN com `creative_requests` filtrando `deleted_at IS NULL`.

### `lead_activities`
```sql
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
organization_id uuid NOT NULL REFERENCES organizations(id),
lead_id uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
activity_type text NOT NULL CHECK (activity_type IN ('stage_change', 'note', 'call', 'whatsapp')),
from_stage_id uuid REFERENCES pipeline_stages(id),
to_stage_id uuid REFERENCES pipeline_stages(id),
body text,
created_by uuid REFERENCES profiles(id),
created_at timestamptz DEFAULT now(),
CONSTRAINT stage_change_requires_stages CHECK (
  activity_type != 'stage_change' OR (from_stage_id IS NOT NULL AND to_stage_id IS NOT NULL)
)
```
> Imutável por design — log de atividades é append-only. Sem `updated_at`.

### `lead_reminders`
```sql
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
organization_id uuid NOT NULL REFERENCES organizations(id),
lead_id uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
scheduled_at timestamptz NOT NULL,
message text NOT NULL,
sent boolean DEFAULT false,
sent_at timestamptz,
created_by uuid REFERENCES profiles(id),
created_at timestamptz DEFAULT now(),
updated_at timestamptz DEFAULT now(),
CONSTRAINT sent_at_required_when_sent CHECK (sent = false OR sent_at IS NOT NULL)
```

### `webhook_events`
```sql
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
organization_id uuid NOT NULL REFERENCES organizations(id),
source text NOT NULL CHECK (source IN ('meta', 'google', 'make')),
external_id text NOT NULL,
payload jsonb,
created_at timestamptz DEFAULT now(),
UNIQUE (organization_id, source, external_id)
```
> Imutável por design — log de idempotência append-only. Sem `updated_at`.

### `ad_integrations`
```sql
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
organization_id uuid NOT NULL REFERENCES organizations(id),
client_id uuid NOT NULL REFERENCES clients(id),
platform text NOT NULL CHECK (platform IN ('google_ads', 'meta')),
account_id text NOT NULL,
access_token_encrypted text NOT NULL,
refresh_token_encrypted text NOT NULL,
token_expires_at timestamptz,
last_refreshed_at timestamptz,
created_at timestamptz DEFAULT now(),
updated_at timestamptz DEFAULT now()
```

### `audit_logs`
```sql
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
organization_id uuid NOT NULL REFERENCES organizations(id),
actor_id uuid REFERENCES profiles(id),
action text NOT NULL CHECK (action IN ('insert', 'update', 'delete')),
table_name text NOT NULL,
record_id uuid NOT NULL,
diff jsonb,
created_at timestamptz DEFAULT now()
```
> Imutável por design — audit trail não pode ser alterado. Sem `updated_at`. Criada no Módulo 1, antes de qualquer outra tabela de domínio.

---

## Isolamento assimétrico (RLS)

A regra central: internos veem tudo da organização; externos veem apenas dados do próprio `client_id`.

| Tabela | Interno | Externo |
|---|---|---|
| `organizations` | Própria org (SELECT only via `id`) | ❌ nunca |
| `profiles` | Todos da org (admin); próprio registro (outros) | ❌ nunca |
| `task_templates` | Todos da org | ❌ nunca |
| `clients` | Todos da org | ❌ nunca |
| `client_credentials` | Todos da org | ❌ nunca |
| `knowledge_blocks` | Todos da org | ❌ nunca |
| `ad_integrations` | Todos da org | ❌ nunca |
| `webhook_events` | Todos da org | ❌ nunca |
| `audit_logs` | Todos da org | ❌ nunca |
| `pipelines` | Todos da org | Só `client_id` próprio |
| `pipeline_stages` | Todos da org | Só do pipeline do `client_id` próprio |
| `leads` | Todos da org | Só do pipeline do `client_id` próprio |
| `lead_activities` | Todos da org | Só do lead do `client_id` próprio |
| `lead_reminders` | Todos da org | ❌ nunca — lembretes são internos da agência |
| `tasks` | Todos da org | ❌ nunca |
| `creative_requests` | Todos da org | ❌ nunca |
| `creative_request_comments` | Todos da org | ❌ nunca — ciclo de revisão é interno (gestor ↔ designer/editor) |

**Padrão RLS — acesso interno (tabelas com `deleted_at`):**
```sql
USING (
  organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
  AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  AND deleted_at IS NULL
)
```

**Padrão RLS — acesso interno (tabelas sem `deleted_at`):**
```sql
USING (
  organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
  AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
)
```

**Padrão RLS — `organizations` (apenas internos; cada org vê apenas a si mesma):**
```sql
USING (
  id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
  AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
)
```

**Padrão RLS — `profiles` SELECT (todos os internos veem todos os perfis internos da org; admin_master vê também externos):**
```sql
USING (
  organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
  AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  AND (
    -- Qualquer interno pode ver perfis internos (necessário para atribuição de equipe em clientes)
    user_type = 'internal'
    -- admin_master pode ver todos os perfis incluindo externos
    OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin_master'
  )
)
```

**Padrão RLS — `profiles` INSERT/UPDATE:**
```
INSERT: apenas via service role (fluxo de convite — Admin API). Sem auto-trigger em auth.users.
         Não implementar database-level trigger para sincronizar auth.users → profiles.
         Toda criação de perfil passa pelo invite Server Action com service role client.

UPDATE (interno): admin_master pode atualizar qualquer perfil da org; usuário pode atualizar o próprio
UPDATE SQL:
  WITH CHECK (
    organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
    AND (
      (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin_master'
      OR id = auth.uid()
    )
  )

DELETE: apenas via service role (Admin API auth.admin.deleteUser + DELETE FROM profiles)

Externos (portal): não acessam profiles diretamente. Identidade consumida via JWT claims.
                   Se o portal precisar exibir nome/avatar do usuário logado, usar auth.getUser() — não queries em profiles.
```

**Padrão RLS — acesso externo (leads como exemplo, com soft-delete):**
```sql
USING (
  organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
  AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'external'
  AND deleted_at IS NULL
  AND pipeline_id IN (
    SELECT id FROM pipelines
    WHERE organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND client_id = (auth.jwt() -> 'app_metadata' ->> 'client_id')::uuid
  )
)
```

**Padrão RLS — `pipeline_stages` — duas políticas separadas (tabela sem `organization_id`):**
```sql
-- Política: interno
USING (
  (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'internal'
  AND pipeline_id IN (
    SELECT id FROM pipelines
    WHERE organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
  )
)

-- Política: externo
USING (
  (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'external'
  AND pipeline_id IN (
    SELECT id FROM pipelines
    WHERE organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
    AND client_id = (auth.jwt() -> 'app_metadata' ->> 'client_id')::uuid
  )
)
```

**Padrão RLS — `pipelines` externo:**
```sql
USING (
  organization_id = (auth.jwt() -> 'app_metadata' ->> 'organization_id')::uuid
  AND (auth.jwt() -> 'app_metadata' ->> 'user_type') = 'external'
  AND client_id = (auth.jwt() -> 'app_metadata' ->> 'client_id')::uuid
)
```

**Padrão RLS — `lead_activities` externo (três níveis de join, com `deleted_at IS NULL` em `leads`):**
```sql
-- Política: externo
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
)
```

**Nota sobre políticas de escrita (INSERT/UPDATE/DELETE):**
Para tabelas onde externos têm acesso de leitura (`pipelines`, `pipeline_stages`, `leads`, `lead_activities`), as políticas de escrita devem ser definidas separadamente por operação. Para tabelas internas (`tasks`, `creative_requests`, `creative_request_comments`, etc.), a regra é: qualquer interno da org pode inserir; somente `admin_master` ou o autor/responsável pode atualizar/deletar. As políticas de escrita serão especificadas em cada módulo.

---

## Storage (Supabase)

Estrutura de pastas com RLS:
```
/{organization_id}/{client_id}/criativos/
/{organization_id}/{client_id}/referencias/
/{organization_id}/{client_id}/anexos/
```

Política: interno acessa toda a org; externo acessa apenas a pasta do próprio `client_id`.

---

## Integrações externas

| Integração | Módulo | Observação |
|---|---|---|
| Uazapi (WhatsApp) | CRM + Criativos | Envio via Server Action com secret no header |
| Webhook Meta/Make | CRM | Rota pública `/api/webhooks/leads` + `X-Webhook-Secret` |
| Google Ads API | Relatórios | OAuth por cliente, tokens em `ad_integrations` |
| Meta Marketing API | Relatórios | OAuth por cliente, tokens em `ad_integrations` |
| LLM (Gemini/OpenAI) | Criativos IA | Server Action, chave em variável de ambiente |
| Stripe / Asaas | Futuro SaaS | Apenas quando houver multi-org em produção |

---


## Nota de implementação SQL — ordem de criação e FKs circulares

Existem **duas** referências circulares no schema que exigem atenção na ordem das migrations:

**Circular 1:** `clients` ↔ `leads`
- `clients.converted_from_lead_id REFERENCES leads(id)`
- `leads.converted_to_client_id REFERENCES clients(id)`

**Circular 2:** `clients` ↔ `profiles`
- `clients.gestor_id / social_media_id / supervisor_id REFERENCES profiles(id)`
- `profiles.client_id REFERENCES clients(id)`

**Ordem correta de criação (distribuída entre módulos):**

**Módulo 1:**
1. `organizations`
2. `audit_logs`
3. `profiles` — sem `client_id` (clients não existe ainda)

**Módulo 2:**
4. `clients` — sem FKs circulares (sem gestor_id, social_media_id, supervisor_id, converted_from_lead_id)
5. `ALTER TABLE profiles ADD COLUMN client_id uuid REFERENCES clients(id)`
6. `ALTER TABLE profiles ADD CONSTRAINT internal_must_not_have_client_id CHECK (user_type != 'internal' OR client_id IS NULL)`
7. `ALTER TABLE profiles ADD CONSTRAINT external_must_have_client_id CHECK (user_type != 'external' OR client_id IS NOT NULL)`
8. `ALTER TABLE clients ADD COLUMN gestor_id uuid REFERENCES profiles(id)`
9. `ALTER TABLE clients ADD COLUMN social_media_id uuid REFERENCES profiles(id)`
10. `ALTER TABLE clients ADD COLUMN supervisor_id uuid REFERENCES profiles(id)`

**Módulo 3:**
11. `leads` — com `converted_to_client_id REFERENCES clients(id)` (já existe)
12. `ALTER TABLE clients ADD COLUMN converted_from_lead_id uuid REFERENCES leads(id)`

---

## Riscos técnicos e decisões tomadas

**R1 — Invalidação de token ao mudar papel**
Ao alterar `role` no admin, chamar `auth.admin.signOut(userId)` via Admin API (service role) para forçar re-login. Implementar junto com o Módulo 1.

**R2 — Criptografia de credenciais**
`client_credentials.password_encrypted` usa AES-256 com chave `CREDENTIALS_SECRET` em variável de ambiente. Criptografar/descriptografar exclusivamente em Server Actions — nunca no cliente. O Supabase nunca armazena nem vê o valor em claro.

**R3 — Segurança do webhook de leads**
Endpoint `/api/webhooks/leads` valida header `X-Webhook-Secret` contra variável de ambiente `WEBHOOK_SECRET`. Qualquer request sem o secret retorna 401.

**R4 — RLS no Storage**
Toda pasta de upload segue `/{organization_id}/{client_id}/`. Políticas de Storage espelham as políticas de banco: interno acessa toda a org, externo só a própria pasta.

**R5 — OAuth por cliente para APIs de Ads**
Tabela `ad_integrations` armazena tokens OAuth criptografados por cliente. Server Action de refresh automático antes de cada chamada à API — usa `last_refreshed_at` + `token_expires_at` para decisão de refresh com backoff. Fluxo de autorização acontece na ficha do cliente (Módulo 2), consumido pelo Módulo 7.

**R6 — Idempotência do webhook de leads**
Meta e Make re-tentam requisições em timeout/5xx. A tabela `webhook_events` tem `UNIQUE (organization_id, source, external_id)`. Antes de inserir um lead, verificar a unicidade — se já existe, retornar 200 sem inserir. Isolamento por `organization_id` garante que `external_id` idêntico de tenants diferentes não colida.

**R10 — Trigger de `updated_at`**
Criar função compartilhada no Módulo 1 e aplicar em todas as tabelas com `updated_at`:
```sql
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

-- Aplicar em cada tabela relevante:
CREATE TRIGGER set_updated_at BEFORE UPDATE ON <table>
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
```
Tabelas: `organizations`, `profiles`, `clients`, `leads`, `tasks`, `creative_requests`, `ad_integrations`, `task_templates`, `knowledge_blocks`, `client_credentials`, `pipelines`, `pipeline_stages`, `lead_reminders`.

> A função `set_updated_at()` é criada no Módulo 1. Cada trigger individual é criado na migration da respectiva tabela — não todos no Módulo 1.

**R7 — Mecanismo de tarefas recorrentes**
`task_templates` com `trigger_type = 'recurring'` exige um motor de execução. Decisão: usar **Supabase Edge Function agendada via Supabase Cron** (disponível no plano gratuito). A função roda diariamente, consulta templates recorrentes com `due_days_offset` e gera as tasks do dia. Documentar no Módulo 4.

**R8 — Índices obrigatórios**
Criar junto às migrações:
```sql
CREATE INDEX ON leads (pipeline_id, stage_id);
CREATE INDEX ON leads (organization_id);
CREATE INDEX ON tasks (assigned_to, status);
CREATE INDEX ON tasks (client_id);
CREATE INDEX ON creative_requests (client_id, status);
CREATE INDEX ON lead_activities (lead_id);
CREATE INDEX ON lead_reminders (scheduled_at, sent);
CREATE INDEX ON audit_logs (organization_id, table_name, record_id);
CREATE INDEX ON webhook_events (organization_id);
-- Um pipeline default por funil de agência (client_id IS NULL)
CREATE UNIQUE INDEX ON pipelines (organization_id) WHERE is_default = true AND client_id IS NULL;
-- Um pipeline default por cliente (client_id IS NOT NULL)
CREATE UNIQUE INDEX ON pipelines (organization_id, client_id) WHERE is_default = true AND client_id IS NOT NULL;
```

**R11 — Webhook usa service-role client (bypassa RLS por design)**
O endpoint `/api/webhooks/leads` é rota pública (sem sessão Supabase). Usa o `SUPABASE_SERVICE_ROLE_KEY` para inserir em `webhook_events` e `leads` via service-role client, que bypassa RLS por design. Isso é intencional e documentado. Não tentar cobrir esse INSERT com políticas RLS de usuário anon. Qualquer outro uso do service-role key deve ser exclusivamente em Server Actions protegidos.

**R9 — Conexão Supabase via pooler no Next.js**
O servidor Next.js deve usar a URL do **connection pooler** do Supabase (porta 6543) em Server Components e Server Actions, não a URL direta (porta 5432). Evita esgotamento de conexões no plano gratuito (limite ~60 conexões diretas). Importante: PgBouncer em transaction mode desabilita prepared statements — usar `?pgbouncer=true&prepare=false` na string de conexão. Variável de ambiente: `SUPABASE_DB_URL` com a URL do pooler.

---

## Soft delete vs. hard delete

**Soft delete** (`deleted_at timestamptz`): `clients`, `leads`, `tasks`, `creative_requests`. Registros com `deleted_at IS NOT NULL` são excluídos das políticas RLS e queries por padrão. Nunca usar hard delete nessas entidades.

**Hard delete intencional** (sem `deleted_at`): `pipelines`, `pipeline_stages`, `ad_integrations`, `client_credentials`, `lead_activities`, `lead_reminders`, `creative_request_comments`, `webhook_events`, `audit_logs`. Essas entidades são removidas fisicamente quando necessário — CASCADE cuida dos filhos onde aplicável.

**Sem soft delete por design (entidades gerenciadas via Admin API ou substituição):** `organizations` (nunca deletada nesta fase), `profiles` (deletada via Admin API + `auth.admin.deleteUser`), `knowledge_blocks` (hard delete OK — conteúdo editorial substituível), `task_templates` (hard delete OK — templates são reconfiguráveis).

---

## Audit log

DDL definido na seção "Modelo de dados" (`audit_logs`). Criada no Módulo 1, antes de qualquer outra tabela de domínio. Toda operação privilegiada (via Server Action) deve inserir um registro.

---

## Variáveis de ambiente

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=       # nunca expor ao cliente
SUPABASE_DB_URL=                 # URL do pooler: porta 6543 + ?pgbouncer=true&prepare=false
                                 # Usado para migrations via supabase db push ou cliente Postgres direto
                                 # O Supabase JS client usa NEXT_PUBLIC_SUPABASE_URL, não esta var

# Segurança
CREDENTIALS_SECRET=              # chave AES-256 para client_credentials (32 bytes hex)
WEBHOOK_SECRET=                  # validação do header X-Webhook-Secret

# Integrações
UAZAPI_URL=
UAZAPI_TOKEN=
LLM_API_KEY=                     # Gemini ou OpenAI

# OAuth — APIs de Ads (Módulo 7)
GOOGLE_ADS_CLIENT_ID=            # OAuth client ID do Google Cloud Console
GOOGLE_ADS_CLIENT_SECRET=        # OAuth client secret
META_APP_ID=                     # Meta App ID do Meta for Developers
META_APP_SECRET=                 # Meta App Secret
```

---

## Ordem de construção dos módulos — escopo detalhado

```
Módulo 1: Admin + RBAC
  → organizations, profiles (sem client_id), audit_logs
  → set_updated_at() trigger (função criada aqui; triggers aplicados em cada módulo)
  → RLS para as tabelas do Módulo 1 (organizations, profiles, audit_logs)
  → convite de usuários, troca de papel, invalidação de sessão

Módulo 2: Base de Clientes
  → clients, knowledge_blocks, client_credentials, ad_integrations (schema only)
  → ALTER TABLE profiles ADD COLUMN client_id + constraints (external_must_have_client_id, internal_must_not_have_client_id)
  → ALTER TABLE clients ADD COLUMN gestor_id, social_media_id, supervisor_id (FKs para profiles)
  → CRUD de clientes, ficha, base de conhecimento, acessos/senhas

Módulo 3: CRM Kanban
  → pipelines, pipeline_stages, leads, lead_activities, lead_reminders, webhook_events
  → Webhook de entrada (Meta/Make), lembretes WhatsApp, conversão com revisão

Módulo 4: Tarefas
  → task_templates, tasks
  → Onboarding automático, Edge Function de recorrência (Supabase Cron)

Módulo 5: Gestão de Criativos
  → creative_requests, creative_request_comments
  → Board kanban, atribuição, notificação WhatsApp via Uazapi

Módulo 6: Solicitação com IA
  → Usa knowledge_blocks (Módulo 2) + creative_requests (Módulo 5)
  → Geração de copy via LLM API

Módulo 7: Relatórios de Ads
  → ad_integrations preenchido (OAuth flow), queries às APIs externas
  → Google Ads API + Meta Marketing API

Módulo 8: Portal Externo
  → UI para (external)/, RLS já pronta desde Módulo 1
  → Acesso do cliente final ao próprio pipeline e leads
```

---

## Regras do projeto

- Construção incremental: um módulo por vez, testando antes de seguir
- `organization_id` e RLS são fundação: nunca omitir, mesmo que o tempo aperte
- Credenciais sensíveis: sempre em variáveis de ambiente, nunca em código
- Server Actions para toda operação privilegiada (Admin API, criptografia, integrações)
- Portal externo: modelo de dados preparado desde o início, UI construída por último
- Nunca usar palavras reservadas/built-in types do PostgreSQL como nomes de coluna: `trigger` → `trigger_type`; `type` → `block_type` / `request_type` / `activity_type`; `user` → `user_id`; `name` é permitido mas arriscado em ORMs — preferir nomes mais específicos quando possível
- `clients.account_links jsonb` — armazenar apenas IDs de conta (ex: Business Manager ID), nunca tokens ou senhas neste campo
