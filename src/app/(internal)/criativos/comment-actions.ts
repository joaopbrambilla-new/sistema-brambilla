'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { writeAuditLog } from '@/lib/audit'
import type { AppMetadata } from '@/types/database'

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

export async function addComment(requestId: string, body: string) {
  const trimmed = body?.trim()
  if (!trimmed) throw new Error('Comentário não pode ser vazio')

  const { actorId, organizationId, supabase } = await getInternalContext()

  // Verify request exists and belongs to org
  const { data: request, error: fetchError } = await supabase
    .from('creative_requests')
    .select('id')
    .eq('id', requestId)
    .eq('organization_id', organizationId)
    .is('deleted_at', null)
    .single()
  if (fetchError || !request) throw new Error('Solicitação não encontrada')

  const { data, error } = await supabase
    .from('creative_request_comments')
    .insert({
      organization_id: organizationId,
      creative_request_id: requestId,
      author_id: actorId,
      body: trimmed,
    })
    .select('id')
    .single()
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'insert',
    table_name: 'creative_request_comments',
    record_id: data.id,
    diff: { creative_request_id: requestId },
  })

  revalidatePath(`/criativos/${requestId}`)
}
