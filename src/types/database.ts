export type UserType = 'internal' | 'external'
export type UserRole = 'admin_master' | 'gestor' | 'sdr' | 'designer' | 'editor'

export interface Organization {
  id: string
  name: string
  slug: string
  plan: string
  settings: Record<string, unknown>
  created_at: string
  updated_at: string
}

export interface Profile {
  id: string
  organization_id: string
  user_type: UserType
  role: UserRole | null
  full_name: string | null
  avatar_url: string | null
  phone: string | null
  // client_id added via ALTER TABLE in Module 2 — null for internal users
  client_id: string | null
  created_at: string
  updated_at: string
}

export interface AuditLog {
  id: string
  organization_id: string
  actor_id: string | null
  action: 'insert' | 'update' | 'delete' | 'read'
  table_name: string
  record_id: string
  diff: Record<string, unknown> | null
  created_at: string
}

export interface AppMetadata {
  user_type: UserType
  organization_id: string
  role?: UserRole
  client_id?: string
}

export type ClientSituacaoOperacional = 'rodando' | 'pausado'
export type ClientRiscoNivel = 'baixo' | 'atencao' | 'problema' | 'sem_vendas'
export type ClientFormaPagamento = 'cartao_credito' | 'boleto_pix'

export interface Client {
  id: string
  organization_id: string
  name: string
  status: 'active' | 'inactive'
  media_budget: number | null
  platforms: string[] | null
  account_links: Record<string, unknown>
  has_external_crm: boolean
  gestor_id: string | null
  social_media_id: string | null
  supervisor_id: string | null
  converted_from_lead_id: string | null
  situacao_operacional: ClientSituacaoOperacional
  risco_nivel: ClientRiscoNivel | null
  risco_motivo: string | null
  forma_pagamento: ClientFormaPagamento | null
  whatsapp_leads: string | null
  link_site: string | null
  verba_google: number | null
  verba_meta: number | null
  link_conta_google: string | null
  link_conta_meta: string | null
  deleted_at: string | null
  created_at: string
  updated_at: string
}

export interface KnowledgeBlock {
  id: string
  organization_id: string
  client_id: string
  block_type: 'historia' | 'diferenciais' | 'publico' | 'tom_de_voz' | 'outros'
  title: string | null
  content: string | null
  position: number
  created_at: string
  updated_at: string
}

// password_encrypted intentionally absent — never returned to the client.
// Use the revealPassword Server Action to decrypt it server-side.
export interface ClientCredential {
  id: string
  organization_id: string
  client_id: string
  label: string
  username: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

// Token fields intentionally absent — stored encrypted, managed in Module 7.
export interface AdIntegration {
  id: string
  organization_id: string
  client_id: string
  platform: 'google_ads' | 'meta'
  account_id: string
  token_expires_at: string | null
  last_refreshed_at: string | null
  created_at: string
  updated_at: string
}

// Server-side only — token fields for Module 7. Never serialize to client, never select in UI queries.
export interface AdIntegrationWithTokens extends AdIntegration {
  access_token_encrypted: string
  refresh_token_encrypted: string
}

// ---- Module 3: CRM Kanban ----

export interface Pipeline {
  id: string
  organization_id: string
  client_id: string | null
  name: string
  is_default: boolean
  created_at: string
  updated_at: string
}

export interface PipelineStage {
  id: string
  pipeline_id: string
  name: string
  position: number
  color: string
  created_at: string
  updated_at: string
}

export type LeadSource = 'meta_lead_ads' | 'google_ads' | 'manual'
export type LeadAdPlatform = 'meta' | 'google'
export type LeadConversionStatus = 'none' | 'pending_review' | 'converted'
export type LeadActivityType = 'stage_change' | 'note' | 'call' | 'whatsapp'

export interface Lead {
  id: string
  organization_id: string
  pipeline_id: string
  stage_id: string
  name: string
  email: string | null
  phone: string | null
  source: LeadSource | null
  campaign_id: string | null
  ad_platform: LeadAdPlatform | null
  custom_fields: Record<string, unknown>
  conversion_status: LeadConversionStatus
  converted_to_client_id: string | null
  deleted_at: string | null
  created_at: string
  updated_at: string
}

export interface LeadActivity {
  id: string
  organization_id: string
  lead_id: string
  activity_type: LeadActivityType
  from_stage_id: string | null
  to_stage_id: string | null
  body: string | null
  created_by: string | null
  created_at: string
}

export interface LeadReminder {
  id: string
  organization_id: string
  lead_id: string
  scheduled_at: string
  message: string
  sent: boolean
  sent_at: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface WebhookEvent {
  id: string
  organization_id: string
  source: 'meta' | 'google' | 'make'
  external_id: string
  payload: Record<string, unknown> | null
  created_at: string
}

// ---- Module 4: Tarefas ----

export type TaskStatus = 'pending' | 'in_progress' | 'done' | 'cancelled'
export type TaskTriggerType = 'client_created' | 'manual' | 'recurring'
export type TaskRecurrenceInterval = 'daily' | 'weekly' | 'monthly'

export interface TaskTemplate {
  id: string
  organization_id: string
  client_id: string | null
  title: string
  description: string | null
  trigger_type: TaskTriggerType
  recurrence_interval: TaskRecurrenceInterval | null
  assigned_role: UserRole | null
  due_offset_days: number
  position: number
  created_at: string
  updated_at: string
}

export interface Task {
  id: string
  organization_id: string
  client_id: string | null
  template_id: string | null
  title: string
  description: string | null
  status: TaskStatus
  assigned_to: string | null
  due_date: string | null
  completed_at: string | null
  created_by: string | null
  deleted_at: string | null
  created_at: string
  updated_at: string
}

// ---- Module 5: Criativos ----

export type CreativeRequestStatus =
  | 'draft'
  | 'requested'
  | 'in_progress'
  | 'review'
  | 'done'
  | 'cancelled'

export type CreativeRequestType = 'image' | 'video' | 'site'

export interface CreativeRequestAttachment {
  storage_path: string
  filename: string
  size: number
  content_type: string
}

export interface CreativeRequest {
  id: string
  organization_id: string
  client_id: string
  requested_by: string | null
  assigned_to: string | null
  request_type: CreativeRequestType
  title: string
  brief: string | null
  ai_generated: boolean
  status: CreativeRequestStatus
  attachments: CreativeRequestAttachment[]
  revision_count: number
  deleted_at: string | null
  created_at: string
  updated_at: string
}

export interface CreativeRequestComment {
  id: string
  organization_id: string
  creative_request_id: string
  author_id: string | null
  body: string
  created_at: string
}

export interface ClienteAnotacao {
  id: string
  organization_id: string
  client_id: string
  autor_id: string
  texto: string
  created_at: string
  autor?: { full_name: string | null } | null
}

// ---- Module 9: Configurações ----

export interface UazapiInstance {
  id: string
  organization_id: string
  label: string
  number: string
  base_url: string
  // token_encrypted omitido — nunca serializar para o cliente
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface OrgSecret {
  id: string
  organization_id: string
  key: string
  // value_encrypted omitido — revelar via Server Action apenas
  updated_at: string
}

export interface WebhookRoute {
  id: string
  organization_id: string
  source: 'meta' | 'google' | 'make' | 'manual'
  pipeline_id: string
  is_active: boolean
  created_at: string
}

export interface RawLead {
  id: string
  organization_id: string
  source: 'meta' | 'google' | 'make' | null
  external_id: string | null
  payload: Record<string, unknown> | null
  status: 'pending' | 'processed' | 'error'
  error_message: string | null
  created_at: string
}
