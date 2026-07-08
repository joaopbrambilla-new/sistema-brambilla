'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { writeAuditLog } from '@/lib/audit'
import type { AppMetadata, UserRole, TaskStatus } from '@/types/database'

const MANAGER_ROLES: UserRole[] = ['admin_master', 'gestor']
const VALID_STATUSES: TaskStatus[] = ['pending', 'in_progress', 'done', 'cancelled']

async function getInternalContext() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')
  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') throw new Error('Acesso negado')
  return {
    actorId: user.id,
    organizationId: metadata.organization_id,
    role: metadata.role as UserRole,
    supabase,
  }
}

export async function createTask(formData: FormData) {
  const { actorId, organizationId, supabase } = await getInternalContext()

  const title = (formData.get('title') as string)?.trim()
  if (!title) throw new Error('Título é obrigatório')

  const clientId = (formData.get('client_id') as string) || null
  const assignedTo = (formData.get('assigned_to') as string) || null
  const dueDateRaw = (formData.get('due_date') as string) || null
  const description = (formData.get('description') as string) || null

  // Validate client belongs to org if provided
  if (clientId) {
    const { data: client } = await supabase
      .from('clients')
      .select('id')
      .eq('id', clientId)
      .eq('organization_id', organizationId)
      .is('deleted_at', null)
      .single()
    if (!client) throw new Error('Cliente inválido')
  }

  // Validate assignee belongs to org if provided
  if (assignedTo) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', assignedTo)
      .eq('organization_id', organizationId)
      .single()
    if (!profile) throw new Error('Responsável inválido')
  }

  const { data, error } = await supabase
    .from('tasks')
    .insert({
      organization_id: organizationId,
      client_id: clientId,
      title,
      description,
      assigned_to: assignedTo,
      due_date: dueDateRaw || null,
      created_by: actorId,
    })
    .select('id')
    .single()
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'insert',
    table_name: 'tasks',
    record_id: data.id,
    diff: { title, client_id: clientId },
  })

  revalidatePath('/tarefas')
  return { id: data.id }
}

export async function updateTaskStatus(taskId: string, status: TaskStatus) {
  if (!VALID_STATUSES.includes(status)) throw new Error('Status inválido')
  const { actorId, organizationId, supabase } = await getInternalContext()

  const completedAt = status === 'done' ? new Date().toISOString() : null

  const { data: updated, error } = await supabase
    .from('tasks')
    .update({ status, completed_at: completedAt })
    .eq('id', taskId)
    .eq('organization_id', organizationId)
    .select('id')
    .single()
  if (error || !updated) throw new Error('Tarefa não encontrada')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'update',
    table_name: 'tasks',
    record_id: taskId,
    diff: { status },
  })

  revalidatePath('/tarefas')
}

// TODO: expose in UI (e.g., inline assignee selector in TaskRow)
export async function assignTask(taskId: string, assignedTo: string | null) {
  const { actorId, organizationId, supabase } = await getInternalContext()

  if (assignedTo) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', assignedTo)
      .eq('organization_id', organizationId)
      .single()
    if (!profile) throw new Error('Responsável inválido')
  }

  const { data: updated, error } = await supabase
    .from('tasks')
    .update({ assigned_to: assignedTo })
    .eq('id', taskId)
    .eq('organization_id', organizationId)
    .select('id')
    .single()
  if (error || !updated) throw new Error('Tarefa não encontrada')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'update',
    table_name: 'tasks',
    record_id: taskId,
    diff: { assigned_to: assignedTo },
  })

  revalidatePath('/tarefas')
}

export async function softDeleteTask(taskId: string) {
  const { actorId, organizationId, role, supabase } = await getInternalContext()

  if (!MANAGER_ROLES.includes(role)) {
    throw new Error('Acesso negado: apenas admin_master e gestor podem excluir tarefas')
  }

  const { data: deleted, error } = await supabase
    .from('tasks')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', taskId)
    .eq('organization_id', organizationId)
    .select('id')
    .single()
  if (error || !deleted) throw new Error('Tarefa não encontrada')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'delete',
    table_name: 'tasks',
    record_id: taskId,
    diff: { soft_deleted: true },
  })

  revalidatePath('/tarefas')
}
