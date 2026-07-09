'use server'

import { revalidatePath } from 'next/cache'
import { createClient as createSupabaseClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { encrypt, decrypt } from '@/lib/crypto'
import { writeAuditLog } from '@/lib/audit'
import type { AppMetadata, UserRole } from '@/types/database'

async function requireAdminMaster() {
  const supabase = await createSupabaseClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')
  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') throw new Error('Acesso negado')
  if ((metadata.role as UserRole) !== 'admin_master') throw new Error('Acesso negado: apenas admin_master')
  return { supabase, user, organizationId: metadata.organization_id }
}

export async function upsertSecret(key: string, value: string) {
  const { supabase, user, organizationId } = await requireAdminMaster()

  const trimmed = value.trim()
  if (!trimmed) throw new Error('Valor não pode estar vazio')

  const { error } = await supabase
    .from('org_secrets')
    .upsert(
      { organization_id: organizationId, key, value_encrypted: encrypt(trimmed), updated_at: new Date().toISOString() },
      { onConflict: 'organization_id,key' }
    )
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: user.id,
    action: 'update',
    table_name: 'org_secrets',
    record_id: organizationId,
    diff: { key },
  })

  revalidatePath('/configuracoes/integracoes')
}

// Reveals decrypted value. Uses admin client to bypass RLS (value_encrypted is admin-only).
export async function revealSecret(key: string): Promise<string> {
  const { organizationId } = await requireAdminMaster()

  const admin = createAdminClient()
  const { data, error } = await admin
    .from('org_secrets')
    .select('value_encrypted, organization_id')
    .eq('organization_id', organizationId)
    .eq('key', key)
    .single()

  if (error || !data) return ''
  if (data.organization_id !== organizationId) throw new Error('Acesso negado')

  return decrypt(data.value_encrypted)
}

export async function testAiConnection(provider: 'gemini' | 'openai'): Promise<{ ok: boolean; message: string }> {
  const { organizationId } = await requireAdminMaster()

  const admin = createAdminClient()
  const key = provider === 'gemini' ? 'gemini_api_key' : 'openai_api_key'

  const { data } = await admin
    .from('org_secrets')
    .select('value_encrypted')
    .eq('organization_id', organizationId)
    .eq('key', key)
    .single()

  if (!data) return { ok: false, message: 'Chave não configurada' }

  const apiKey = decrypt(data.value_encrypted)

  try {
    if (provider === 'gemini') {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`,
        { signal: AbortSignal.timeout(8000) }
      )
      if (res.ok) return { ok: true, message: 'Gemini conectado' }
      const err = await res.json().catch(() => ({}))
      return { ok: false, message: (err as { error?: { message?: string } }).error?.message ?? `HTTP ${res.status}` }
    } else {
      const res = await fetch('https://api.openai.com/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(8000),
      })
      if (res.ok) return { ok: true, message: 'OpenAI conectado' }
      return { ok: false, message: `HTTP ${res.status}` }
    }
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Erro de conexão' }
  }
}

export async function updateAiProvider(provider: 'gemini' | 'openai') {
  const { supabase, user, organizationId } = await requireAdminMaster()

  const { data: org, error: fetchError } = await supabase
    .from('organizations')
    .select('settings')
    .eq('id', organizationId)
    .single()
  if (fetchError || !org) throw new Error('Organização não encontrada')

  const settings = (org.settings as Record<string, unknown>) ?? {}
  const { error } = await supabase
    .from('organizations')
    .update({ settings: { ...settings, ai_provider: provider } })
    .eq('id', organizationId)
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: user.id,
    action: 'update',
    table_name: 'organizations',
    record_id: organizationId,
    diff: { ai_provider: provider },
  })

  revalidatePath('/configuracoes/integracoes')
  revalidatePath('/configuracoes/relatorios')
}
