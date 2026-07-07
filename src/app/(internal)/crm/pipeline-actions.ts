'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { writeAuditLog } from '@/lib/audit'
import type { AppMetadata, UserRole } from '@/types/database'

async function getInternalContext(requireManagerRole = false) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')
  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') throw new Error('Acesso negado')
  if (requireManagerRole && metadata.role !== 'admin_master' && metadata.role !== 'gestor') {
    throw new Error('Acesso negado — somente gestores e admins podem gerenciar pipelines')
  }
  return {
    actorId: user.id,
    organizationId: metadata.organization_id,
    role: metadata.role as UserRole,
    supabase,
  }
}

export async function createPipeline(formData: FormData) {
  const name = formData.get('name') as string
  const clientId = (formData.get('client_id') as string) || null
  const isDefault = formData.get('is_default') === 'true'
  if (!name) throw new Error('Nome é obrigatório')

  const { actorId, organizationId, supabase } = await getInternalContext(true)

  const { data, error } = await supabase
    .from('pipelines')
    .insert({ organization_id: organizationId, name, client_id: clientId, is_default: isDefault })
    .select('id')
    .single()
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'insert',
    table_name: 'pipelines',
    record_id: data.id,
    diff: { name, client_id: clientId, is_default: isDefault },
  })

  revalidatePath('/crm/pipelines')
  return { id: data.id }
}

export async function updatePipeline(pipelineId: string, formData: FormData) {
  const name = formData.get('name') as string
  const isDefault = formData.get('is_default') === 'true'
  if (!name) throw new Error('Nome é obrigatório')

  const { actorId, organizationId, supabase } = await getInternalContext(true)

  const { data: updated, error } = await supabase
    .from('pipelines')
    .update({ name, is_default: isDefault })
    .eq('id', pipelineId)
    .eq('organization_id', organizationId)
    .select('id')
    .single()
  if (error || !updated) throw new Error('Pipeline não encontrado')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'update',
    table_name: 'pipelines',
    record_id: pipelineId,
    diff: { name, is_default: isDefault },
  })

  revalidatePath('/crm/pipelines')
  revalidatePath(`/crm/pipelines/${pipelineId}`)
}

export async function deletePipeline(pipelineId: string) {
  const { actorId, organizationId, supabase } = await getInternalContext(true)

  // Refuse if leads exist in any stage of this pipeline
  const { count } = await supabase
    .from('leads')
    .select('id', { count: 'exact', head: true })
    .eq('pipeline_id', pipelineId)
    .eq('organization_id', organizationId)
    .is('deleted_at', null)
  if (count && count > 0) throw new Error('Remova todos os leads antes de excluir o pipeline')

  const { data: deleted, error } = await supabase
    .from('pipelines')
    .delete()
    .eq('id', pipelineId)
    .eq('organization_id', organizationId)
    .select('id')
    .single()
  if (error || !deleted) throw new Error('Pipeline não encontrado')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'delete',
    table_name: 'pipelines',
    record_id: pipelineId,
    diff: null,
  })

  revalidatePath('/crm/pipelines')
}

export async function createStage(pipelineId: string, formData: FormData) {
  const name = formData.get('name') as string
  const color = (formData.get('color') as string) || '#6366f1'
  if (!name) throw new Error('Nome é obrigatório')

  const { actorId, organizationId, supabase } = await getInternalContext(true)

  const { data: pipeline, error: pipelineError } = await supabase
    .from('pipelines')
    .select('id')
    .eq('id', pipelineId)
    .eq('organization_id', organizationId)
    .single()
  if (pipelineError || !pipeline) throw new Error('Pipeline não encontrado')

  // Get max position in this pipeline
  const { data: stages } = await supabase
    .from('pipeline_stages')
    .select('position')
    .eq('pipeline_id', pipelineId)
    .order('position', { ascending: false })
    .limit(1)
  const nextPosition = stages && stages.length > 0 ? stages[0].position + 1 : 0

  const { data, error } = await supabase
    .from('pipeline_stages')
    .insert({ pipeline_id: pipelineId, name, color, position: nextPosition })
    .select('id')
    .single()
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'insert',
    table_name: 'pipeline_stages',
    record_id: data.id,
    diff: { pipeline_id: pipelineId, name, color, position: nextPosition },
  })

  revalidatePath(`/crm/pipelines/${pipelineId}`)
  revalidatePath('/crm')
}

export async function updateStage(stageId: string, pipelineId: string, formData: FormData) {
  const name = formData.get('name') as string
  const color = (formData.get('color') as string) || '#6366f1'
  if (!name) throw new Error('Nome é obrigatório')

  const { actorId, organizationId, supabase } = await getInternalContext(true)

  const { data: updated, error } = await supabase
    .from('pipeline_stages')
    .update({ name, color })
    .eq('id', stageId)
    .eq('pipeline_id', pipelineId)
    .select('id')
    .single()
  if (error || !updated) throw new Error('Estágio não encontrado')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'update',
    table_name: 'pipeline_stages',
    record_id: stageId,
    diff: { name, color },
  })

  revalidatePath(`/crm/pipelines/${pipelineId}`)
  revalidatePath('/crm')
}

export async function deleteStage(stageId: string, pipelineId: string) {
  const { actorId, organizationId, supabase } = await getInternalContext(true)

  // Refuse if leads exist in this stage
  const { count } = await supabase
    .from('leads')
    .select('id', { count: 'exact', head: true })
    .eq('stage_id', stageId)
    .eq('organization_id', organizationId)
    .is('deleted_at', null)
  if (count && count > 0) throw new Error('Mova os leads antes de excluir o estágio')

  const { data: deleted, error } = await supabase
    .from('pipeline_stages')
    .delete()
    .eq('id', stageId)
    .eq('pipeline_id', pipelineId)
    .select('id')
    .single()
  if (error || !deleted) throw new Error('Estágio não encontrado')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'delete',
    table_name: 'pipeline_stages',
    record_id: stageId,
    diff: null,
  })

  revalidatePath(`/crm/pipelines/${pipelineId}`)
  revalidatePath('/crm')
}

export async function reorderStages(pipelineId: string, orderedStageIds: string[]) {
  const { actorId, organizationId, supabase } = await getInternalContext(true)

  // Update positions in order — each stage in this pipeline
  const updates = orderedStageIds.map((id, index) =>
    supabase
      .from('pipeline_stages')
      .update({ position: index })
      .eq('id', id)
      .eq('pipeline_id', pipelineId)
  )
  const results = await Promise.all(updates)
  const failed = results.find(r => r.error)
  if (failed?.error) throw new Error(failed.error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'update',
    table_name: 'pipeline_stages',
    record_id: orderedStageIds[0] ?? pipelineId,
    diff: { reordered_pipeline_id: pipelineId, ordered_ids: orderedStageIds },
  })

  revalidatePath(`/crm/pipelines/${pipelineId}`)
  revalidatePath('/crm')
}
