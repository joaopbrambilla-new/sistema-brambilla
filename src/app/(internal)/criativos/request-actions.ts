'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { writeAuditLog } from '@/lib/audit'
import type { AppMetadata, UserRole, CreativeRequestStatus, CreativeRequestType } from '@/types/database'

const MANAGER_ROLES: UserRole[] = ['admin_master', 'gestor']
const VALID_STATUSES: CreativeRequestStatus[] = [
  'draft', 'requested', 'in_progress', 'review', 'done', 'cancelled',
]
const VALID_TYPES: CreativeRequestType[] = ['image', 'video', 'site']

const TRANSITIONS: Record<CreativeRequestStatus, CreativeRequestStatus[]> = {
  draft:       ['requested', 'cancelled'],
  requested:   ['in_progress', 'cancelled'],
  in_progress: ['review', 'cancelled'],
  review:      ['in_progress', 'done', 'cancelled'],
  done:        [],
  cancelled:   [],
}

async function getInternalContext(requireManager = false) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')
  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') throw new Error('Acesso negado')
  if (requireManager && !MANAGER_ROLES.includes(metadata.role as UserRole)) {
    throw new Error('Acesso negado: apenas admin_master e gestor podem realizar esta ação')
  }
  return {
    actorId: user.id,
    organizationId: metadata.organization_id,
    role: metadata.role as UserRole,
    supabase,
  }
}

export async function createCreativeRequest(formData: FormData) {
  const { actorId, organizationId, supabase } = await getInternalContext(true)

  const title = (formData.get('title') as string)?.trim()
  if (!title) throw new Error('Título é obrigatório')

  const requestType = formData.get('request_type') as CreativeRequestType
  if (!VALID_TYPES.includes(requestType)) throw new Error('Tipo de criativo inválido')

  const clientId = (formData.get('client_id') as string) || null
  if (!clientId) throw new Error('Cliente é obrigatório')

  const { data: client } = await supabase
    .from('clients')
    .select('id')
    .eq('id', clientId)
    .eq('organization_id', organizationId)
    .is('deleted_at', null)
    .single()
  if (!client) throw new Error('Cliente inválido')

  const brief = (formData.get('brief') as string) || null
  const aiGenerated = formData.get('ai_generated') === 'true'
  const assignedTo = (formData.get('assigned_to') as string) || null

  if (assignedTo) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', assignedTo)
      .eq('organization_id', organizationId)
      .eq('user_type', 'internal')
      .single()
    if (!profile) throw new Error('Responsável inválido')
  }

  const { data, error } = await supabase
    .from('creative_requests')
    .insert({
      organization_id: organizationId,
      client_id: clientId,
      requested_by: actorId,
      assigned_to: assignedTo,
      request_type: requestType,
      title,
      brief,
      status: 'draft',
      ai_generated: aiGenerated,
    })
    .select('id')
    .single()
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'insert',
    table_name: 'creative_requests',
    record_id: data.id,
    diff: { title, request_type: requestType, client_id: clientId },
  })

  revalidatePath('/criativos')
  return { id: data.id }
}

export async function updateRequestStatus(requestId: string, status: CreativeRequestStatus) {
  if (!VALID_STATUSES.includes(status)) throw new Error('Status inválido')
  const { actorId, organizationId, supabase } = await getInternalContext()

  const { data: current, error: fetchError } = await supabase
    .from('creative_requests')
    .select('status, revision_count')
    .eq('id', requestId)
    .eq('organization_id', organizationId)
    .is('deleted_at', null)
    .single()
  if (fetchError || !current) throw new Error('Solicitação não encontrada')

  const currentStatus = current.status as CreativeRequestStatus
  if (!TRANSITIONS[currentStatus].includes(status)) {
    throw new Error(`Transição de status inválida: ${currentStatus} → ${status}`)
  }

  const updates: Record<string, unknown> = { status }
  // Increment only when actually entering review (not already in review)
  if (status === 'review' && currentStatus !== 'review') {
    updates.revision_count = current.revision_count + 1
  }

  const { data: updated, error } = await supabase
    .from('creative_requests')
    .update(updates)
    .eq('id', requestId)
    .eq('organization_id', organizationId)
    .is('deleted_at', null)
    .select('id')
    .single()
  if (error || !updated) throw new Error('Solicitação não encontrada')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'update',
    table_name: 'creative_requests',
    record_id: requestId,
    diff: { status },
  })

  revalidatePath('/criativos')
  revalidatePath(`/criativos/${requestId}`)
}

export async function assignRequest(requestId: string, assignedTo: string | null) {
  const { actorId, organizationId, supabase } = await getInternalContext(true)

  // Fetch current request to detect actual assignee change
  const { data: current, error: fetchError } = await supabase
    .from('creative_requests')
    .select('assigned_to, title')
    .eq('id', requestId)
    .eq('organization_id', organizationId)
    .is('deleted_at', null)
    .single()
  if (fetchError || !current) throw new Error('Solicitação não encontrada')

  const assigneeChanged = current.assigned_to !== assignedTo

  let assigneeName: string | null = null
  let assigneePhone: string | null = null

  if (assignedTo) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('id, full_name, phone')
      .eq('id', assignedTo)
      .eq('organization_id', organizationId)
      .eq('user_type', 'internal')
      .single()
    if (!profile) throw new Error('Responsável inválido')
    assigneeName = profile.full_name
    assigneePhone = profile.phone
  }

  const { data: updated, error } = await supabase
    .from('creative_requests')
    .update({ assigned_to: assignedTo })
    .eq('id', requestId)
    .eq('organization_id', organizationId)
    .is('deleted_at', null)
    .select('id, title')
    .single()
  if (error || !updated) throw new Error('Solicitação não encontrada')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'update',
    table_name: 'creative_requests',
    record_id: requestId,
    diff: { assigned_to: assignedTo },
  })

  // WhatsApp notification — fire and forget, only when assignee actually changed
  if (assignedTo && assigneePhone && assigneeChanged) {
    const uazapiUrl = process.env.UAZAPI_URL
    const uazapiToken = process.env.UAZAPI_TOKEN
    if (uazapiUrl && uazapiToken) {
      fetch(`${uazapiUrl}/message/sendText`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', token: uazapiToken },
        body: JSON.stringify({
          number: assigneePhone,
          text: `Olá${assigneeName ? `, ${assigneeName}` : ''}! Você recebeu um novo criativo para produzir: *${updated.title}*. Acesse o sistema para ver os detalhes.`,
        }),
      }).catch(err => console.error('[uazapi] falha ao enviar WhatsApp:', err.message))
    }
  }

  revalidatePath('/criativos')
  revalidatePath(`/criativos/${requestId}`)
}

export async function softDeleteRequest(requestId: string) {
  const { actorId, organizationId, supabase } = await getInternalContext(true)

  const { data: deleted, error } = await supabase
    .from('creative_requests')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', requestId)
    .eq('organization_id', organizationId)
    .select('id')
    .single()
  if (error || !deleted) throw new Error('Solicitação não encontrada')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'delete',
    table_name: 'creative_requests',
    record_id: requestId,
    diff: { soft_deleted: true },
  })

  revalidatePath('/criativos')
}
