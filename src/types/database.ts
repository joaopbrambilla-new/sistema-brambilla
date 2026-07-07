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
