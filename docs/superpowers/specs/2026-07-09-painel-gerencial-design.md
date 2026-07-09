# Painel Gerencial / Configurações — Design Spec

## Visão Geral

Painel central de configuração e administração do sistema operacional da Brambilla Digital. Substitui a página `/admin` atual e centraliza todas as configurações técnicas, integrações e gestão de equipe em um único hub estruturado em sub-páginas.

---

## Rotas e Estrutura

### Hub — `/configuracoes`

Landing page com cards para cada seção. Cada card exibe um **badge de status** calculado no Server Component (ex: "3 integrações ativas", "Token Meta expirado"). Visível apenas para `admin_master`. Gestores que tentarem acessar o hub são redirecionados para `/configuracoes/relatorios` (única seção a que têm acesso).

### Sub-páginas

| Rota | Acesso | Descrição |
|------|--------|-----------|
| `/configuracoes/organizacao` | admin_master | Nome, slug (read-only), plano (read-only) |
| `/configuracoes/equipe` | admin_master | Gestão de membros — absorve `/admin` atual |
| `/configuracoes/integracoes` | admin_master | Uazapi, Google Ads, Meta Ads, IA |
| `/configuracoes/webhooks` | admin_master | URL de entrada, roteamento, logs |
| `/configuracoes/relatorios` | admin_master + gestor | Configs de geração de relatório |

`/admin` vira redirect permanente (308) para `/configuracoes/equipe`.

---

## Controle de Acesso

- Todas as rotas verificam `user_type === 'internal'` e `deleted_at IS NULL` via Supabase auth.
- `admin_master`: acesso total a todas as sub-páginas e ao hub.
- `gestor`: acesso restrito a `/configuracoes/relatorios` apenas; tentativa de acessar qualquer outra sub-página redireciona para `/configuracoes/relatorios`.
- Outros roles (`social_media`, `colaborador`): redirect para `/dashboard` em qualquer rota de `/configuracoes`.
- Server Actions em cada seção revalidam o role antes de qualquer mutação.

---

## Seções em Detalhe

### 1. Organização (`/configuracoes/organizacao`)

**Dados exibidos:**
- Nome da agência (editável)
- Slug (read-only — usado em URLs futuras)
- Plano (read-only por enquanto: `free`)

**Armazenamento:** Campos `name` e `slug` da tabela `organizations`. Atualização via Server Action com audit log.

---

### 2. Equipe (`/configuracoes/equipe`)

Migração direta do `/admin` atual:
- Lista de membros internos com nome e papel
- Convidar novo membro (fluxo de e-mail existente via `InviteForm`)
- Alterar papel de um membro
- Desativar membro (soft — futuro)

**Sem alteração de lógica** — apenas mudança de rota. `/admin` passa a redirecionar aqui.

---

### 3. Integrações (`/configuracoes/integracoes`)

Página única com 4 blocos independentes.

#### 3a. WhatsApp — Uazapi

Múltiplas instâncias por organização. Cada instância tem:
- `label` — nome descritivo (ex: "Recepção de Leads", "Notificações Internas")
- `number` — número do WhatsApp
- `base_url` — URL base da API Uazapi
- `token_encrypted` — token de autenticação (AES-256-GCM via `crypto.ts`)
- `is_active` — ativo/inativo

UI: lista de instâncias com botão "Testar conexão" por linha (faz GET no endpoint de status do Uazapi e retorna badge verde/vermelho), botão "Adicionar instância", edição inline, remover com confirmação.

#### 3b. Google Ads — Credenciais do App

Campos (criptografados em `org_secrets`):
- `google_ads_client_id`
- `google_ads_client_secret`

Estes são as credenciais do **aplicativo OAuth** registrado no Google Cloud Console — distintos dos tokens por cliente que ficam em `ad_integrations`. Campos exibidos mascarados (`••••••`) com botão revelar.

#### 3c. Meta Ads — Credenciais do App

Campos (criptografados em `org_secrets`):
- `meta_app_id`
- `meta_app_secret`

Mesma lógica dos campos de Google Ads.

#### 3d. Inteligência Artificial

Campos (criptografados em `org_secrets`):
- `gemini_api_key`
- `openai_api_key`

Seletor de **provider padrão** (`gemini` | `openai`) armazenado em `organizations.settings.ai_provider`. Botão "Testar conexão" por provider (faz chamada simples de ping à API).

---

### 4. Webhooks (`/configuracoes/webhooks`)

#### URL de entrada

URL gerada pelo sistema, read-only:
```
https://<domínio>/api/webhooks/leads
```
Botão "Copiar URL". Esta URL é o endpoint que recebe leads via POST de fontes externas (Meta Lead Ads, Google Ads, Make.com, etc.).

O endpoint `/api/webhooks/leads` precisa ser criado neste módulo. Ele:
1. Lê o `organization_id` da query string ou de um header de autenticação (`X-Org-Token`)
2. Valida o payload mínimo (nome ou telefone)
3. Grava em `raw_leads` (já existente) com `status = 'pending'`
4. Consulta `webhook_routes` para determinar o pipeline de destino
5. Cria o lead no pipeline correto via insert em `leads`
6. Marca o `raw_lead` como `status = 'processed'` ou `status = 'error'`

#### Roteamento

Tabela de regras: **fonte → pipeline de destino**.

- `source`: `'meta'` | `'google'` | `'make'` | `'manual'`
- `pipeline_id`: FK para `pipelines`
- `is_active`: boolean

UI: lista de regras com selects inline, botão "Adicionar regra", remover com confirmação.

#### Log de entradas

Tabela das últimas 100 entradas de `raw_leads`, com colunas:
- Data/hora
- Fonte (`source`)
- Status (`pending` | `processed` | `error`)
- Payload resumido (nome/telefone se disponível)
- Mensagem de erro (se houver)

Filtros: por status, por fonte. Sem busca full-text.

---

### 5. Relatórios (`/configuracoes/relatorios`)

Acessível por `admin_master` e `gestor`.

Configurações de geração de relatório (armazenadas em `organizations.settings.reports`):
- **Período padrão**: `7d` | `30d` | `90d`
- **Métricas incluídas**: checkboxes — Impressões, Cliques, CTR, CPC, CPM, Conversões, Investimento
- **Provider de IA padrão para insights**: herda de `settings.ai_provider` (read-only aqui, editável em Integrações)

---

## Modelo de Dados

### Nova tabela: `uazapi_instances`

```sql
CREATE TABLE uazapi_instances (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  label           text        NOT NULL,
  number          text        NOT NULL,
  base_url        text        NOT NULL,
  token_encrypted text        NOT NULL,
  is_active       boolean     NOT NULL DEFAULT true,
  created_at      timestamptz DEFAULT now(),
  updated_at      timestamptz DEFAULT now()
);
-- RLS: internal users da mesma org podem SELECT; admin_master pode INSERT/UPDATE/DELETE
```

### Nova tabela: `org_secrets`

```sql
CREATE TABLE org_secrets (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  key             text        NOT NULL,
  value_encrypted text        NOT NULL,
  updated_at      timestamptz DEFAULT now(),
  UNIQUE (organization_id, key)
);
-- RLS: apenas admin_master da mesma org pode SELECT/INSERT/UPDATE/DELETE
-- Valores sempre criptografados com crypto.ts antes de inserir
```

Chaves usadas: `gemini_api_key`, `openai_api_key`, `google_ads_client_id`, `google_ads_client_secret`, `meta_app_id`, `meta_app_secret`.

### Nova tabela: `webhook_routes`

```sql
CREATE TABLE webhook_routes (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  source          text        NOT NULL CHECK (source IN ('meta', 'google', 'make', 'manual')),
  pipeline_id     uuid        NOT NULL REFERENCES pipelines(id) ON DELETE CASCADE,
  is_active       boolean     NOT NULL DEFAULT true,
  created_at      timestamptz DEFAULT now(),
  UNIQUE (organization_id, source)
);
-- RLS: admin_master da mesma org
```

### Alteração em `raw_leads`

Adicionar coluna `status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processed', 'error'))` e `error_message text`.

### `organizations.settings` (jsonb)

Campos adicionados sem migração:
- `settings.ai_provider`: `'gemini'` | `'openai'` (default `'gemini'`)
- `settings.reports`: `{ default_period: '30d', metrics: string[] }`

---

## Padrões de UX

- **Campos sensíveis:** mascarados por padrão (`••••••`). Botão olho revela o valor via Server Action (descriptografa sob demanda — valor nunca vem no HTML inicial).
- **Testar conexão:** botão que dispara Server Action, retorna `{ ok: boolean; message: string }`. Badge verde "Conectado" ou vermelho com mensagem de erro.
- **Formulários inline:** sem modais. Edição na própria página, padrão já estabelecido no sistema.
- **Status badges no hub:** calculados no Server Component, sem fetch adicional. Ex: conta `uazapi_instances` ativas, verifica `token_expires_at < now()` em `ad_integrations`.
- **Navegação:** item "Configurações" adicionado na Sidebar para `admin_master`; gestores não veem o item (acessam `/configuracoes/relatorios` por link direto ou futura adição).

---

## Fora do Escopo

- Camada SaaS / super-admin global
- Billing e gestão de planos
- OAuth flow por cliente (tokens individuais em `ad_integrations` — permanece na ficha do cliente)
- Disparo ativo pelo WhatsApp (este módulo é só configuração de conexão)
- Notificações e insights automáticos de IA
- Templates visuais de relatório
