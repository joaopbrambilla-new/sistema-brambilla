'use server'

import { revalidatePath } from 'next/cache'
import { createClient as createSupabaseClient } from '@/lib/supabase/server'
import { writeAuditLog } from '@/lib/audit'
import type { AppMetadata, UserRole } from '@/types/database'

const ROLE_CAN_SOFT_DELETE: UserRole[] = ['admin_master', 'gestor']

async function getActorContext() {
  const supabase = await createSupabaseClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')

  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') throw new Error('Acesso negado')

  return {
    supabase,
    actorId: user.id,
    organizationId: metadata.organization_id,
    role: metadata.role as UserRole,
  }
}

export async function createClient(formData: FormData) {
  const { supabase, actorId, organizationId } = await getActorContext()

  const name = (formData.get('name') as string)?.trim()
  if (!name) throw new Error('Nome é obrigatório')

  const rawBudget = formData.get('media_budget') as string
  const rawPlatforms = formData.getAll('platforms') as string[]

  const { data: client, error } = await supabase
    .from('clients')
    .insert({
      organization_id: organizationId,
      name,
      status: (formData.get('status') as string) || 'active',
      media_budget: rawBudget ? Number(rawBudget) : null,
      platforms: rawPlatforms.length > 0 ? rawPlatforms : null,
      has_external_crm: formData.get('has_external_crm') === 'true',
      gestor_id: (formData.get('gestor_id') as string) || null,
      social_media_id: (formData.get('social_media_id') as string) || null,
      supervisor_id: (formData.get('supervisor_id') as string) || null,
    })
    .select('id')
    .single()
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'insert',
    table_name: 'clients',
    record_id: client.id,
    diff: { name },
  })

  revalidatePath('/clientes')
  return { id: client.id }
}

export async function updateClient(clientId: string, formData: FormData) {
  const { supabase, actorId, organizationId } = await getActorContext()

  const name = (formData.get('name') as string)?.trim()
  if (!name) throw new Error('Nome é obrigatório')

  const rawBudget = formData.get('media_budget') as string
  const rawPlatforms = formData.getAll('platforms') as string[]

  const { data: updated, error } = await supabase
    .from('clients')
    .update({
      name,
      status: (formData.get('status') as string) || 'active',
      media_budget: rawBudget ? Number(rawBudget) : null,
      platforms: rawPlatforms.length > 0 ? rawPlatforms : null,
      has_external_crm: formData.get('has_external_crm') === 'true',
      gestor_id: (formData.get('gestor_id') as string) || null,
      social_media_id: (formData.get('social_media_id') as string) || null,
      supervisor_id: (formData.get('supervisor_id') as string) || null,
    })
    .eq('id', clientId)
    .eq('organization_id', organizationId)
    .select('id')
    .single()
  if (error || !updated) throw new Error('Cliente não encontrado ou sem permissão para editar')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'update',
    table_name: 'clients',
    record_id: clientId,
    diff: { name },
  })

  revalidatePath('/clientes')
  revalidatePath(`/clientes/${clientId}`)
}

export async function softDeleteClient(clientId: string) {
  const { supabase, actorId, organizationId, role } = await getActorContext()

  if (!ROLE_CAN_SOFT_DELETE.includes(role)) {
    throw new Error('Acesso negado: apenas admin_master e gestor podem excluir clientes')
  }

  const { data: updated, error } = await supabase
    .from('clients')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', clientId)
    .eq('organization_id', organizationId)
    .select('id')
    .single()
  if (error || !updated) throw new Error('Cliente não encontrado ou sem permissão para excluir')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'delete',
    table_name: 'clients',
    record_id: clientId,
    diff: { soft_deleted: true },
  })

  revalidatePath('/clientes')
}
