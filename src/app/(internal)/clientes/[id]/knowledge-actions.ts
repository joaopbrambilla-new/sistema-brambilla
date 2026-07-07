'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { writeAuditLog } from '@/lib/audit'
import type { AppMetadata, KnowledgeBlock } from '@/types/database'

const VALID_BLOCK_TYPES: KnowledgeBlock['block_type'][] = [
  'historia',
  'diferenciais',
  'publico',
  'tom_de_voz',
  'outros',
]

async function getInternalContext() {
  const supabase = await createClient()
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
  }
}

export async function createKnowledgeBlock(clientId: string, formData: FormData) {
  const { supabase, actorId, organizationId } = await getInternalContext()

  const blockType = formData.get('block_type') as string
  if (!VALID_BLOCK_TYPES.includes(blockType as KnowledgeBlock['block_type'])) {
    throw new Error('Tipo de bloco inválido')
  }

  const { data, error } = await supabase
    .from('knowledge_blocks')
    .insert({
      organization_id: organizationId,
      client_id: clientId,
      block_type: blockType,
      title: (formData.get('title') as string) || null,
      content: (formData.get('content') as string) || null,
      position: Number(formData.get('position') ?? 0),
    })
    .select('id')
    .single()
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'insert',
    table_name: 'knowledge_blocks',
    record_id: data.id,
    diff: { client_id: clientId, block_type: blockType },
  })

  revalidatePath(`/clientes/${clientId}`)
}

export async function updateKnowledgeBlock(
  blockId: string,
  clientId: string,
  formData: FormData,
) {
  const { supabase, actorId, organizationId } = await getInternalContext()

  const { data: updated, error } = await supabase
    .from('knowledge_blocks')
    .update({
      title: (formData.get('title') as string) || null,
      content: (formData.get('content') as string) || null,
    })
    .eq('id', blockId)
    .eq('organization_id', organizationId)
    .eq('client_id', clientId)
    .select('id')
    .single()
  if (error || !updated) throw new Error('Bloco não encontrado')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'update',
    table_name: 'knowledge_blocks',
    record_id: blockId,
    diff: { client_id: clientId },
  })

  revalidatePath(`/clientes/${clientId}`)
}

export async function deleteKnowledgeBlock(blockId: string, clientId: string) {
  const { supabase, actorId, organizationId } = await getInternalContext()

  const { data: deleted, error } = await supabase
    .from('knowledge_blocks')
    .delete()
    .eq('id', blockId)
    .eq('organization_id', organizationId)
    .eq('client_id', clientId)
    .select('id')
    .single()
  if (error || !deleted) throw new Error('Bloco não encontrado')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'delete',
    table_name: 'knowledge_blocks',
    record_id: blockId,
    diff: { client_id: clientId },
  })

  revalidatePath(`/clientes/${clientId}`)
}
