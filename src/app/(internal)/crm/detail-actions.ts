'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { writeAuditLog } from '@/lib/audit'
import type { AppMetadata, UserRole, LeadActivityType } from '@/types/database'

const VALID_ACTIVITY_TYPES: LeadActivityType[] = ['note', 'call', 'whatsapp']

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

export async function createActivity(leadId: string, formData: FormData) {
  const activityType = formData.get('activity_type') as LeadActivityType
  const body = (formData.get('body') as string) || null

  if (!VALID_ACTIVITY_TYPES.includes(activityType)) throw new Error('Tipo de atividade inválido')

  const { actorId, organizationId, supabase } = await getInternalContext()

  // Verify lead belongs to org
  const { data: lead, error: leadError } = await supabase
    .from('leads')
    .select('id')
    .eq('id', leadId)
    .eq('organization_id', organizationId)
    .single()
  if (leadError || !lead) throw new Error('Lead não encontrado')

  const { error } = await supabase.from('lead_activities').insert({
    organization_id: organizationId,
    lead_id: leadId,
    activity_type: activityType,
    body,
    created_by: actorId,
  })
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'insert',
    table_name: 'lead_activities',
    record_id: leadId,
    diff: { activity_type: activityType, body },
  })

  revalidatePath(`/crm/leads/${leadId}`)
}

export async function createReminder(leadId: string, formData: FormData) {
  const scheduledAt = formData.get('scheduled_at') as string
  const message = formData.get('message') as string

  if (!scheduledAt) throw new Error('Data/hora é obrigatória')
  if (!message) throw new Error('Mensagem é obrigatória')

  const { actorId, organizationId, supabase } = await getInternalContext()

  const { data: lead, error: leadError } = await supabase
    .from('leads')
    .select('id')
    .eq('id', leadId)
    .eq('organization_id', organizationId)
    .single()
  if (leadError || !lead) throw new Error('Lead não encontrado')

  const { error } = await supabase.from('lead_reminders').insert({
    organization_id: organizationId,
    lead_id: leadId,
    scheduled_at: scheduledAt,
    message,
    created_by: actorId,
  })
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'insert',
    table_name: 'lead_reminders',
    record_id: leadId,
    diff: { scheduled_at: scheduledAt, message },
  })

  revalidatePath(`/crm/leads/${leadId}`)
}

export async function deleteReminder(reminderId: string, leadId: string) {
  const { actorId, organizationId, supabase } = await getInternalContext()

  const { data: deleted, error } = await supabase
    .from('lead_reminders')
    .delete()
    .eq('id', reminderId)
    .eq('lead_id', leadId)
    .eq('organization_id', organizationId)
    .select('id')
    .single()
  if (error || !deleted) throw new Error('Lembrete não encontrado')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'delete',
    table_name: 'lead_reminders',
    record_id: reminderId,
    diff: null,
  })

  revalidatePath(`/crm/leads/${leadId}`)
}

export async function sendWhatsApp(leadId: string, phone: string, message: string) {
  const uazapiUrl = process.env.UAZAPI_URL
  const uazapiToken = process.env.UAZAPI_TOKEN
  if (!uazapiUrl || !uazapiToken) throw new Error('Uazapi não configurado (UAZAPI_URL / UAZAPI_TOKEN)')
  if (!phone) throw new Error('Telefone do lead é obrigatório para enviar WhatsApp')
  if (!message) throw new Error('Mensagem é obrigatória')

  const { actorId, organizationId, supabase } = await getInternalContext()

  // Verify lead belongs to org and get phone
  const { data: lead, error: leadError } = await supabase
    .from('leads')
    .select('id, phone')
    .eq('id', leadId)
    .eq('organization_id', organizationId)
    .single()
  if (leadError || !lead) throw new Error('Lead não encontrado')

  const res = await fetch(`${uazapiUrl}/message/sendText`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', token: uazapiToken },
    body: JSON.stringify({ number: phone, text: message }),
  })
  if (!res.ok) throw new Error(`Falha ao enviar WhatsApp: ${res.statusText}`)

  const { error: actError } = await supabase.from('lead_activities').insert({
    organization_id: organizationId,
    lead_id: leadId,
    activity_type: 'whatsapp',
    body: message,
    created_by: actorId,
  })
  if (actError) throw new Error(actError.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'insert',
    table_name: 'lead_activities',
    record_id: leadId,
    diff: { activity_type: 'whatsapp', phone, message },
  })

  revalidatePath(`/crm/leads/${leadId}`)
}

export async function requestConversion(leadId: string) {
  const { actorId, organizationId, supabase } = await getInternalContext()

  const { data: lead, error: leadError } = await supabase
    .from('leads')
    .select('id, conversion_status')
    .eq('id', leadId)
    .eq('organization_id', organizationId)
    .single()
  if (leadError || !lead) throw new Error('Lead não encontrado')
  if (lead.conversion_status !== 'none') throw new Error('Lead já está em processo de conversão')

  const { data: updated, error } = await supabase
    .from('leads')
    .update({ conversion_status: 'pending_review' })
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
    diff: { conversion_status: { from: 'none', to: 'pending_review' } },
  })

  revalidatePath(`/crm/leads/${leadId}`)
  revalidatePath('/crm')
}

export async function approveConversion(leadId: string, formData: FormData) {
  const clientName = formData.get('client_name') as string
  if (!clientName) throw new Error('Nome do cliente é obrigatório')

  const { actorId, organizationId, role, supabase } = await getInternalContext()
  if (role !== 'admin_master' && role !== 'gestor') throw new Error('Acesso negado')

  const { data: lead, error: leadError } = await supabase
    .from('leads')
    .select('id, conversion_status, pipeline_id')
    .eq('id', leadId)
    .eq('organization_id', organizationId)
    .single()
  if (leadError || !lead) throw new Error('Lead não encontrado')
  if (lead.conversion_status !== 'pending_review') throw new Error('Lead não está aguardando conversão')

  // Create client record
  const { data: newClient, error: clientError } = await supabase
    .from('clients')
    .insert({
      organization_id: organizationId,
      name: clientName,
    })
    .select('id')
    .single()
  if (clientError || !newClient) throw new Error(clientError?.message ?? 'Erro ao criar cliente')

  // Update lead: mark as converted
  const { error: leadUpdateError } = await supabase
    .from('leads')
    .update({
      conversion_status: 'converted',
      converted_to_client_id: newClient.id,
    })
    .eq('id', leadId)
    .eq('organization_id', organizationId)
  if (leadUpdateError) throw new Error(leadUpdateError.message)

  // Update client: link back to lead
  const { error: clientUpdateError } = await supabase
    .from('clients')
    .update({ converted_from_lead_id: leadId })
    .eq('id', newClient.id)
    .eq('organization_id', organizationId)
  if (clientUpdateError) throw new Error(clientUpdateError.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'insert',
    table_name: 'clients',
    record_id: newClient.id,
    diff: { converted_from_lead_id: leadId, name: clientName },
  })
  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'update',
    table_name: 'leads',
    record_id: leadId,
    diff: { conversion_status: { from: 'pending_review', to: 'converted' }, converted_to_client_id: newClient.id },
  })

  revalidatePath(`/crm/leads/${leadId}`)
  revalidatePath('/crm')
  revalidatePath('/clientes')

  return { clientId: newClient.id }
}
