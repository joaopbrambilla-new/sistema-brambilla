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
  created_at: string
  updated_at: string
  // NOTE: client_id is NOT here — it is added via ALTER TABLE in Module 2
}

export interface AuditLog {
  id: string
  organization_id: string
  actor_id: string | null  // no FK — audit records must outlive their actors
  action: 'insert' | 'update' | 'delete'
  table_name: string
  record_id: string
  diff: Record<string, unknown> | null
  created_at: string
}

// Shape of app_metadata inside the Supabase JWT
export interface AppMetadata {
  user_type: UserType
  organization_id: string
  role?: UserRole        // only for internal users
  client_id?: string     // only for external users (added in Module 2)
}
