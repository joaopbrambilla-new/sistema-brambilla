'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { writeAuditLog } from '@/lib/audit'
import type { AppMetadata, UserRole, TaskTriggerType, TaskRecurrenceInterval } from '@/types/database'

const MANAGER_ROLES: UserRole[] = ['admin_master', 'gestor']

async function getManagerContext() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')
  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') throw new Error('Acesso negado')
  if (!MANAGER_ROLES.includes(metadata.role as UserRole)) {
    throw new Error('Acesso negado: apenas admin_master e gestor podem gerenciar modelos')
  }
  return {
    actorId: user.id,
    organizationId: metadata.organization_id,
    supabase,
  }
}

export async function createTemplate(formData: FormData) {
  const { actorId, organizationId, supabase } = await getManagerContext()

  const title = (formData.get('title') as string)?.trim()
  if (!title) throw new Error('Título é obrigatório')

  const triggerType = formData.get('trigger_type') as TaskTriggerType
  const validTriggers: TaskTriggerType[] = ['client_created', 'manual', 'recurring']
  if (!validTriggers.includes(triggerType)) throw new Error('Tipo de gatilho inválido')

  const recurrenceInterval = (formData.get('recurrence_interval') as TaskRecurrenceInterval) || null
  if (triggerType === 'recurring' && !recurrenceInterval) {
    throw new Error('Intervalo de recorrência é obrigatório para tarefas recorrentes')
  }

  const clientId = (formData.get('client_id') as string) || null
  const assignedRole = (formData.get('assigned_role') as UserRole) || null
  const dueOffsetDays = parseInt((formData.get('due_offset_days') as string) || '0', 10)
  if (isNaN(dueOffsetDays) || dueOffsetDays < 0) throw new Error('Prazo em dias inválido')
  const description = (formData.get('description') as string) || null

  const { data, error } = await supabase
    .from('task_templates')
    .insert({
      organization_id: organizationId,
      client_id: clientId,
      title,
      description,
      trigger_type: triggerType,
      recurrence_interval: triggerType === 'recurring' ? recurrenceInterval : null,
      assigned_role: assignedRole,
      due_offset_days: dueOffsetDays,
    })
    .select('id')
    .single()
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'insert',
    table_name: 'task_templates',
    record_id: data.id,
    diff: { title, trigger_type: triggerType },
  })

  revalidatePath('/tarefas/templates')
  return { id: data.id }
}

export async function updateTemplate(templateId: string, formData: FormData) {
  const { actorId, organizationId, supabase } = await getManagerContext()

  const title = (formData.get('title') as string)?.trim()
  if (!title) throw new Error('Título é obrigatório')

  const triggerType = formData.get('trigger_type') as TaskTriggerType
  const validTriggers: TaskTriggerType[] = ['client_created', 'manual', 'recurring']
  if (!validTriggers.includes(triggerType)) throw new Error('Tipo de gatilho inválido')

  const recurrenceInterval = (formData.get('recurrence_interval') as TaskRecurrenceInterval) || null
  if (triggerType === 'recurring' && !recurrenceInterval) {
    throw new Error('Intervalo de recorrência é obrigatório para tarefas recorrentes')
  }

  const clientId = (formData.get('client_id') as string) || null
  const assignedRole = (formData.get('assigned_role') as UserRole) || null
  const dueOffsetDays = parseInt((formData.get('due_offset_days') as string) || '0', 10)
  if (isNaN(dueOffsetDays) || dueOffsetDays < 0) throw new Error('Prazo em dias inválido')
  const description = (formData.get('description') as string) || null

  const { data: updated, error } = await supabase
    .from('task_templates')
    .update({
      client_id: clientId,
      title,
      description,
      trigger_type: triggerType,
      recurrence_interval: triggerType === 'recurring' ? recurrenceInterval : null,
      assigned_role: assignedRole,
      due_offset_days: dueOffsetDays,
    })
    .eq('id', templateId)
    .eq('organization_id', organizationId)
    .select('id')
    .single()
  if (error || !updated) throw new Error('Modelo não encontrado')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'update',
    table_name: 'task_templates',
    record_id: templateId,
    diff: { title, trigger_type: triggerType },
  })

  revalidatePath('/tarefas/templates')
}

export async function deleteTemplate(templateId: string) {
  const { actorId, organizationId, supabase } = await getManagerContext()

  const { data: deleted, error } = await supabase
    .from('task_templates')
    .delete()
    .eq('id', templateId)
    .eq('organization_id', organizationId)
    .select('id')
    .single()
  if (error || !deleted) throw new Error('Modelo não encontrado')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'delete',
    table_name: 'task_templates',
    record_id: templateId,
    diff: null,
  })

  revalidatePath('/tarefas/templates')
}
