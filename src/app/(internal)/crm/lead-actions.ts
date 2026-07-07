'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { writeAuditLog } from '@/lib/audit'
import type { AppMetadata, UserRole, LeadSource } from '@/types/database'

const VALID_SOURCES: LeadSource[] = ['meta_lead_ads', 'google_ads', 'manual']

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

export async function createLead(pipelineId: string, formData: FormData) {
  const name = formData.get('name') as string
  const email = (formData.get('email') as string) || null
  const phone = (formData.get('phone') as string) || null
  const source = (formData.get('source') as LeadSource) || 'manual'
  const stageId = formData.get('stage_id') as string

  if (!name) throw new Error('Nome é obrigatório')
  if (!stageId) throw new Error('Estágio é obrigatório')
  if (!VALID_SOURCES.includes(source)) throw new Error('Origem inválida')

  const { actorId, organizationId, supabase } = await getInternalContext()

  // Verify stage belongs to this pipeline (security: use RLS-filtered client)
  const { data: stage, error: stageError } = await supabase
    .from('pipeline_stages')
    .select('id')
    .eq('id', stageId)
    .eq('pipeline_id', pipelineId)
    .single()
  if (stageError || !stage) throw new Error('Estágio inválido')

  const { data, error } = await supabase
    .from('leads')
    .insert({
      organization_id: organizationId,
      pipeline_id: pipelineId,
      stage_id: stageId,
      name,
      email,
      phone,
      source,
    })
    .select('id')
    .single()
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'insert',
    table_name: 'leads',
    record_id: data.id,
    diff: { pipeline_id: pipelineId, stage_id: stageId, name, source },
  })

  revalidatePath('/crm')
  return { id: data.id }
}

export async function updateLead(leadId: string, formData: FormData) {
  const name = formData.get('name') as string
  const email = (formData.get('email') as string) || null
  const phone = (formData.get('phone') as string) || null
  if (!name) throw new Error('Nome é obrigatório')

  const { actorId, organizationId, supabase } = await getInternalContext()

  const { data: updated, error } = await supabase
    .from('leads')
    .update({ name, email, phone })
    .eq('id', leadId)
    .eq('organization_id', organizationId)
    .select('id')
    .single()
  if (error || !updated) throw new Error('Lead não encontrado')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'update',
    table_name: 'leads',
    record_id: leadId,
    diff: { name, email, phone },
  })

  revalidatePath('/crm')
  revalidatePath(`/crm/leads/${leadId}`)
}

export async function moveLead(leadId: string, newStageId: string) {
  const { actorId, organizationId, supabase } = await getInternalContext()

  // Get current stage for the activity log
  const { data: lead, error: leadError } = await supabase
    .from('leads')
    .select('stage_id, pipeline_id')
    .eq('id', leadId)
    .eq('organization_id', organizationId)
    .single()
  if (leadError || !lead) throw new Error('Lead não encontrado')

  const fromStageId = lead.stage_id

  // Verify target stage belongs to the same pipeline (prevents cross-pipeline moves)
  const { data: targetStage, error: stageError } = await supabase
    .from('pipeline_stages')
    .select('id')
    .eq('id', newStageId)
    .eq('pipeline_id', lead.pipeline_id)
    .single()
  if (stageError || !targetStage) throw new Error('Estágio inválido para este pipeline')

  const { data: updated, error } = await supabase
    .from('leads')
    .update({ stage_id: newStageId })
    .eq('id', leadId)
    .eq('organization_id', organizationId)
    .select('id')
    .single()
  if (error || !updated) throw new Error('Lead não encontrado')

  // Append stage_change activity (RLS allows internal INSERT)
  const { error: actError } = await supabase.from('lead_activities').insert({
    organization_id: organizationId,
    lead_id: leadId,
    activity_type: 'stage_change',
    from_stage_id: fromStageId,
    to_stage_id: newStageId,
    created_by: actorId,
  })
  if (actError) throw new Error(actError.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'update',
    table_name: 'leads',
    record_id: leadId,
    diff: { stage_id: { from: fromStageId, to: newStageId } },
  })

  revalidatePath('/crm')
  revalidatePath(`/crm/leads/${leadId}`)
}

export async function softDeleteLead(leadId: string) {
  const { actorId, organizationId, supabase } = await getInternalContext()

  const { data: deleted, error } = await supabase
    .from('leads')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', leadId)
    .eq('organization_id', organizationId)
    .select('id')
    .single()
  if (error || !deleted) throw new Error('Lead não encontrado')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'delete',
    table_name: 'leads',
    record_id: leadId,
    diff: null,
  })

  revalidatePath('/crm')
}
