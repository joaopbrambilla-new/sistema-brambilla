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

export async function createUazapiInstance(formData: FormData) {
  const { supabase, user, organizationId } = await requireAdminMaster()

  const label = (formData.get('label') as string)?.trim()
  const number = (formData.get('number') as string)?.trim()
  const baseUrl = (formData.get('base_url') as string)?.trim().replace(/\/$/, '')
  const token = (formData.get('token') as string)?.trim()

  if (!label || !number || !baseUrl || !token) {
    throw new Error('Todos os campos são obrigatórios')
  }

  const { data, error } = await supabase
    .from('uazapi_instances')
    .insert({
      organization_id: organizationId,
      label,
      number,
      base_url: baseUrl,
      token_encrypted: encrypt(token),
      is_active: true,
    })
    .select('id')
    .single()
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: user.id,
    action: 'insert',
    table_name: 'uazapi_instances',
    record_id: data.id,
    diff: { label, number },
  })

  revalidatePath('/configuracoes/integracoes')
}

export async function updateUazapiInstance(id: string, formData: FormData) {
  const { supabase, user, organizationId } = await requireAdminMaster()

  const label = (formData.get('label') as string)?.trim()
  const number = (formData.get('number') as string)?.trim()
  const baseUrl = (formData.get('base_url') as string)?.trim().replace(/\/$/, '')
  const token = (formData.get('token') as string)?.trim()
  const isActive = formData.get('is_active') === 'true'

  if (!label || !number || !baseUrl) throw new Error('label, number e base_url são obrigatórios')

  const update: Record<string, unknown> = { label, number, base_url: baseUrl, is_active: isActive }
  if (token) update.token_encrypted = encrypt(token)

  const { error } = await supabase
    .from('uazapi_instances')
    .update(update)
    .eq('id', id)
    .eq('organization_id', organizationId)
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: user.id,
    action: 'update',
    table_name: 'uazapi_instances',
    record_id: id,
    diff: { label, number },
  })

  revalidatePath('/configuracoes/integracoes')
}

export async function deleteUazapiInstance(id: string) {
  const { supabase, user, organizationId } = await requireAdminMaster()

  const { error } = await supabase
    .from('uazapi_instances')
    .delete()
    .eq('id', id)
    .eq('organization_id', organizationId)
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: user.id,
    action: 'delete',
    table_name: 'uazapi_instances',
    record_id: id,
    diff: {},
  })

  revalidatePath('/configuracoes/integracoes')
}

export async function testUazapiConnection(id: string): Promise<{ ok: boolean; message: string }> {
  const { organizationId } = await requireAdminMaster()

  // Use admin client to read token_encrypted (bypasses RLS column omission)
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('uazapi_instances')
    .select('base_url, number, token_encrypted, organization_id')
    .eq('id', id)
    .single()

  if (error || !data) return { ok: false, message: 'Instância não encontrada' }
  if (data.organization_id !== organizationId) return { ok: false, message: 'Acesso negado' }

  const token = decrypt(data.token_encrypted)

  try {
    const res = await fetch(
      `${data.base_url}/instance/fetchInstances`,
      {
        headers: { Authorization: token },
        signal: AbortSignal.timeout(8000),
      }
    )
    if (res.ok) return { ok: true, message: 'Conectado com sucesso' }
    return { ok: false, message: `Erro HTTP ${res.status}` }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro de conexão'
    return { ok: false, message: msg }
  }
}
