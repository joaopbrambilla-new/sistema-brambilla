'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { writeAuditLog } from '@/lib/audit'
import type { AppMetadata, CreativeRequestAttachment } from '@/types/database'

const MAX_FILE_SIZE = 20 * 1024 * 1024 // 20MB

async function getInternalContext() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')
  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') throw new Error('Acesso negado')
  return {
    actorId: user.id,
    organizationId: metadata.organization_id,
    supabase,
  }
}

export async function uploadAttachment(requestId: string, formData: FormData) {
  const { actorId, organizationId, supabase } = await getInternalContext()

  const file = formData.get('file') as File | null
  if (!file || file.size === 0) throw new Error('Arquivo inválido')
  if (file.size > MAX_FILE_SIZE) throw new Error('Arquivo muito grande (máximo 20MB)')

  const { data: request, error: fetchError } = await supabase
    .from('creative_requests')
    .select('id, attachments')
    .eq('id', requestId)
    .eq('organization_id', organizationId)
    .is('deleted_at', null)
    .single()
  if (fetchError || !request) throw new Error('Solicitação não encontrada')

  const storagePath = `${organizationId}/${requestId}/${Date.now()}-${file.name}`
  const buffer = Buffer.from(await file.arrayBuffer())

  const { error: uploadError } = await supabase.storage
    .from('criativos')
    .upload(storagePath, buffer, { contentType: file.type, upsert: false })
  if (uploadError) throw new Error(`Falha no upload: ${uploadError.message}`)

  const currentAttachments = (request.attachments as CreativeRequestAttachment[]) ?? []
  const newAttachment: CreativeRequestAttachment = {
    storage_path: storagePath,
    filename: file.name,
    size: file.size,
    content_type: file.type,
  }

  const { error: updateError } = await supabase
    .from('creative_requests')
    .update({ attachments: [...currentAttachments, newAttachment] })
    .eq('id', requestId)
    .eq('organization_id', organizationId)
  if (updateError) throw new Error(updateError.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'update',
    table_name: 'creative_requests',
    record_id: requestId,
    diff: { attachment_added: file.name },
  })

  revalidatePath(`/criativos/${requestId}`)
}

export async function removeAttachment(requestId: string, storagePath: string) {
  const { actorId, organizationId, supabase } = await getInternalContext()

  // Validate storagePath belongs to this org (first segment must be organizationId)
  if (!storagePath.startsWith(`${organizationId}/`)) {
    throw new Error('Acesso negado')
  }

  const { data: request, error: fetchError } = await supabase
    .from('creative_requests')
    .select('id, attachments')
    .eq('id', requestId)
    .eq('organization_id', organizationId)
    .is('deleted_at', null)
    .single()
  if (fetchError || !request) throw new Error('Solicitação não encontrada')

  const currentAttachments = (request.attachments as CreativeRequestAttachment[]) ?? []
  const updated = currentAttachments.filter(a => a.storage_path !== storagePath)

  // Remove from storage first
  const { error: storageError } = await supabase.storage.from('criativos').remove([storagePath])
  if (storageError) throw new Error(`Falha ao remover arquivo: ${storageError.message}`)

  const { error: updateError } = await supabase
    .from('creative_requests')
    .update({ attachments: updated })
    .eq('id', requestId)
    .eq('organization_id', organizationId)
  if (updateError) throw new Error(updateError.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'update',
    table_name: 'creative_requests',
    record_id: requestId,
    diff: { attachment_removed: storagePath },
  })

  revalidatePath(`/criativos/${requestId}`)
}
