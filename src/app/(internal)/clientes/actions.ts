'use server'

import { revalidatePath } from 'next/cache'
import { createClient as createSupabaseClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { writeAuditLog } from '@/lib/audit'
import type { AppMetadata, UserRole, ClientSituacaoOperacional, ClientRiscoNivel, ClientFormaPagamento } from '@/types/database'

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

  const rawVerbaGoogle = formData.get('verba_google') as string
  const rawVerbaMeta = formData.get('verba_meta') as string
  const rawRiscoNivel = (formData.get('risco_nivel') as string) || null
  const rawFormaPagamento = (formData.get('forma_pagamento') as string) || null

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
      situacao_operacional: ((formData.get('situacao_operacional') as string) || 'rodando') as ClientSituacaoOperacional,
      risco_nivel: rawRiscoNivel as ClientRiscoNivel | null,
      risco_motivo: (formData.get('risco_motivo') as string) || null,
      forma_pagamento: rawFormaPagamento as ClientFormaPagamento | null,
      whatsapp_leads: (formData.get('whatsapp_leads') as string) || null,
      link_site: (formData.get('link_site') as string) || null,
      verba_google: rawVerbaGoogle ? Number(rawVerbaGoogle) : null,
      verba_meta: rawVerbaMeta ? Number(rawVerbaMeta) : null,
      link_conta_google: (formData.get('link_conta_google') as string) || null,
      link_conta_meta: (formData.get('link_conta_meta') as string) || null,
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

  const rawVerbaGoogle = formData.get('verba_google') as string
  const rawVerbaMeta = formData.get('verba_meta') as string
  const rawRiscoNivel = (formData.get('risco_nivel') as string) || null
  const rawFormaPagamento = (formData.get('forma_pagamento') as string) || null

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
      situacao_operacional: ((formData.get('situacao_operacional') as string) || 'rodando') as ClientSituacaoOperacional,
      risco_nivel: rawRiscoNivel as ClientRiscoNivel | null,
      risco_motivo: (formData.get('risco_motivo') as string) || null,
      forma_pagamento: rawFormaPagamento as ClientFormaPagamento | null,
      whatsapp_leads: (formData.get('whatsapp_leads') as string) || null,
      link_site: (formData.get('link_site') as string) || null,
      verba_google: rawVerbaGoogle ? Number(rawVerbaGoogle) : null,
      verba_meta: rawVerbaMeta ? Number(rawVerbaMeta) : null,
      link_conta_google: (formData.get('link_conta_google') as string) || null,
      link_conta_meta: (formData.get('link_conta_meta') as string) || null,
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
    throw new Error('Acesso negado: apenas admin_master e gestor podem arquivar clientes')
  }

  const { data: updated, error } = await supabase
    .from('clients')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', clientId)
    .eq('organization_id', organizationId)
    .select('id')
    .single()
  if (error || !updated) throw new Error('Cliente não encontrado ou sem permissão para arquivar')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'update',
    table_name: 'clients',
    record_id: clientId,
    diff: { archived: true },
  })

  revalidatePath('/clientes')
  revalidatePath(`/clientes/${clientId}`)
}

export async function restoreClient(clientId: string) {
  const { supabase, actorId, organizationId, role } = await getActorContext()

  if (!ROLE_CAN_SOFT_DELETE.includes(role)) {
    throw new Error('Acesso negado: apenas admin_master e gestor podem restaurar clientes')
  }

  // Use admin client to bypass RLS (archived clients have deleted_at IS NOT NULL, blocked by SELECT policy)
  const admin = createAdminClient()
  const { data: updated, error } = await admin
    .from('clients')
    .update({ deleted_at: null })
    .eq('id', clientId)
    .eq('organization_id', organizationId)
    .select('id')
    .single()
  if (error || !updated) throw new Error('Cliente arquivado não encontrado')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'update',
    table_name: 'clients',
    record_id: clientId,
    diff: { archived: false, restored: true },
  })

  revalidatePath('/clientes')
}

export async function hardDeleteClient(clientId: string) {
  const { actorId, organizationId, role } = await getActorContext()

  if (role !== 'admin_master') {
    throw new Error('Acesso negado: apenas admin_master pode excluir clientes definitivamente')
  }

  const admin = createAdminClient()

  // Confirm client is archived and belongs to org before hard delete
  const { data: client, error: findError } = await admin
    .from('clients')
    .select('id, name, deleted_at')
    .eq('id', clientId)
    .eq('organization_id', organizationId)
    .single()
  if (findError || !client) throw new Error('Cliente não encontrado')
  if (!client.deleted_at) throw new Error('Só é possível excluir definitivamente clientes já arquivados')

  // CASCADE FKs handle all dependent records automatically
  const { error } = await admin.from('clients').delete().eq('id', clientId)
  if (error) throw new Error(`Erro ao excluir: ${error.message}`)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'delete',
    table_name: 'clients',
    record_id: clientId,
    diff: { hard_deleted: true, name: client.name },
  })

  revalidatePath('/clientes')
}
