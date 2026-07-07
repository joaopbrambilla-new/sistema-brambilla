# Arquitetura — Sistema Operacional Brambilla Digital

> Documento de referência. Leia antes de modificar qualquer estrutura de banco ou autenticação.
> Spec completa: `docs/superpowers/specs/2026-07-07-sistema-operacional-brambilla-design.md`

## Stack

- **Frontend/Backend:** Next.js 14+ (App Router) + TypeScript
- **Banco/Auth/Storage:** Supabase Cloud (gratuito)
- **Hospedagem:** Docker + EasyPanel (VPS)

## Princípios inegociáveis

1. Toda tabela tem `organization_id` — multi-tenancy desde o início (exceção documentada: `pipeline_stages` herda via FK)
2. RLS em todas as tabelas, sem exceção
3. Dois tipos de usuário: `internal` (equipe) e `external` (cliente final)
4. Isolamento assimétrico: externos veem apenas os próprios dados; internos veem tudo da org
5. Credenciais sensíveis: AES-256, somente em Server Actions

## Autenticação

JWT + `app_metadata` do Supabase Auth. Campos no token:
- `user_type`: `'internal'` | `'external'`
- `organization_id`: UUID da organização
- `role`: papel do usuário interno (`admin_master`, `gestor`, `sdr`, `designer`, `editor`)
- `client_id`: UUID do cliente (apenas para externos)

## Estrutura de rotas

```
(auth)/          → login, convite
(internal)/      → equipe interna — protegido por middleware
(external)/      → portal do cliente — protegido por middleware
```

## Ordem de construção dos módulos

1. Admin + RBAC
2. Base de Clientes
3. CRM Kanban
4. Tarefas
5. Gestão de Criativos
6. Solicitação com IA
7. Relatórios de Ads
8. Portal Externo

## Constraints críticos (leia antes de alterar o schema)

**FK circulares — não rodar DDL verbatim:**
`clients` ↔ `profiles` e `clients` ↔ `leads` são circulares. Ver "Nota de implementação SQL" no spec para a ordem exata de 12 passos distribuídos entre módulos.

**Exceção `organization_id`:**
`pipeline_stages` não tem `organization_id` direto — herda isolamento via `pipeline_id → pipelines.organization_id`.

**Soft delete vs. hard delete:**
Soft delete (`deleted_at`): `clients`, `leads`, `tasks`, `creative_requests`.
Hard delete: todas as demais entidades de domínio.
Queries em `creative_request_comments` devem filtrar pelo `deleted_at IS NULL` do pai.

**`profiles.client_id`:**
Não existe no CREATE TABLE do Módulo 1. Adicionado via ALTER no Módulo 2.
