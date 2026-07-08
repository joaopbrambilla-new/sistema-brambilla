'use server'

import { revalidatePath } from 'next/cache'
import { createClient as createSupabaseClient } from '@/lib/supabase/server'
import { writeAuditLog } from '@/lib/audit'
import type { AppMetadata, UserRole } from '@/types/database'

const ROLE_CAN_SOFT_DELETE: UserRole[] = ['admin_master', 'gestor']

async function validateAssigneeIds(
  supabase: Awaited<ReturnType<typeof createSupabaseClient>>,
  ids: (string | null)[],
) {
  const validIds = ids.filter((id): id is string => Boolean(id))
  if (validIds.length === 0) return
  const { data } = await supabase
    .from('profiles')
    .select('id')
    .in('id', validIds)
  if ((data?.length ?? 0) !== validIds.length) {
    throw new Error('Perfil de equipe inválido')
  }
}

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

  const gestorId = (formData.get('gestor_id') as string) || null
  const socialMediaId = (formData.get('social_media_id') as string) || null
  const supervisorId = (formData.get('supervisor_id') as string) || null
  await validateAssigneeIds(supabase, [gestorId, socialMediaId, supervisorId])

  const { data: client, error } = await supabase
    .from('clients')
    .insert({
      organization_id: organizationId,
      name,
      status: (formData.get('status') as string) || 'active',
      media_budget: rawBudget ? Number(rawBudget) : null,
      platforms: rawPlatforms.length > 0 ? rawPlatforms : null,
      has_external_crm: formData.get('has_external_crm') === 'true',
      gestor_id: gestorId,
      social_media_id: socialMediaId,
      supervisor_id: supervisorId,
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

  // Onboarding: create tasks from all client_created templates for this org
  const { data: onboardingTemplates } = await supabase
    .from('task_templates')
    .select('id, title, description, due_offset_days')
    .eq('organization_id', organizationId)
    .eq('trigger_type', 'client_created')
    .order('position', { ascending: true })

  if (onboardingTemplates && onboardingTemplates.length > 0) {
    const todayUtc = new Date().toISOString().split('T')[0]
    const addDays = (dateStr: string, days: number) => {
      const [y, m, d] = dateStr.split('-').map(Number)
      return new Date(Date.UTC(y, m - 1, d + days)).toISOString().split('T')[0]
    }
    const tasksToInsert = onboardingTemplates.map(tmpl => ({
      organization_id: organizationId,
      client_id: client.id,
      template_id: tmpl.id,
      title: tmpl.title,
      description: tmpl.description,
      status: 'pending' as const,
      due_date: tmpl.due_offset_days > 0 ? addDays(todayUtc, tmpl.due_offset_days) : null,
      created_by: actorId,
    }))
    const { error: tasksError } = await supabase.from('tasks').insert(tasksToInsert)
    if (tasksError) {
      // Onboarding task creation failure must not block client creation
      console.error('[onboarding] failed to create tasks:', tasksError.message)
    }
  }

  revalidatePath('/clientes')
  revalidatePath('/tarefas')
  return { id: client.id }
}

export async function updateClient(clientId: string, formData: FormData) {
  const { supabase, actorId, organizationId } = await getActorContext()

  const name = (formData.get('name') as string)?.trim()
  if (!name) throw new Error('Nome é obrigatório')

  const rawBudget = formData.get('media_budget') as string
  const rawPlatforms = formData.getAll('platforms') as string[]

  const gestorId = (formData.get('gestor_id') as string) || null
  const socialMediaId = (formData.get('social_media_id') as string) || null
  const supervisorId = (formData.get('supervisor_id') as string) || null
  await validateAssigneeIds(supabase, [gestorId, socialMediaId, supervisorId])

  const { data: updated, error } = await supabase
    .from('clients')
    .update({
      name,
      status: (formData.get('status') as string) || 'active',
      media_budget: rawBudget ? Number(rawBudget) : null,
      platforms: rawPlatforms.length > 0 ? rawPlatforms : null,
      has_external_crm: formData.get('has_external_crm') === 'true',
      gestor_id: gestorId,
      social_media_id: socialMediaId,
      supervisor_id: supervisorId,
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
  revalidatePath(`/clientes/${clientId}`)
}
