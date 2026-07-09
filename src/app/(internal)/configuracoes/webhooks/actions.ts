'use server'

import { revalidatePath } from 'next/cache'
import { createClient as createSupabaseClient } from '@/lib/supabase/server'
import { writeAuditLog } from '@/lib/audit'
import type { AppMetadata, UserRole } from '@/types/database'

async function requireAdminMaster() {
  const supabase = await createSupabaseClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')
  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') throw new Error('Acesso negado')
  if ((metadata.role as UserRole) !== 'admin_master') throw new Error('Acesso negado: apenas admin_master')
  return { supabase, user, organizationId: metadata.organization_id }
}

const VALID_SOURCES = ['meta', 'google', 'make', 'manual'] as const
type WebhookSource = typeof VALID_SOURCES[number]

export async function createWebhookRoute(formData: FormData) {
  const { supabase, user, organizationId } = await requireAdminMaster()

  const source = formData.get('source') as string
  const pipelineId = formData.get('pipeline_id') as string

  if (!VALID_SOURCES.includes(source as WebhookSource)) throw new Error('Fonte inválida')
  if (!pipelineId) throw new Error('Pipeline obrigatório')

  const { data, error } = await supabase
    .from('webhook_routes')
    .insert({
      organization_id: organizationId,
      source: source as WebhookSource,
      pipeline_id: pipelineId,
      is_active: true,
    })
    .select('id')
    .single()
  if (error) {
    if (error.code === '23505') throw new Error(`Já existe uma rota para a fonte "${source}"`)
    throw new Error(error.message)
  }

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: user.id,
    action: 'insert',
    table_name: 'webhook_routes',
    record_id: data.id,
    diff: { source, pipeline_id: pipelineId },
  })

  revalidatePath('/configuracoes/webhooks')
}

export async function updateWebhookRoute(id: string, formData: FormData) {
  const { supabase, user, organizationId } = await requireAdminMaster()

  const pipelineId = formData.get('pipeline_id') as string
  const isActive = formData.get('is_active') === 'true'

  if (!pipelineId) throw new Error('Pipeline obrigatório')

  const { error } = await supabase
    .from('webhook_routes')
    .update({ pipeline_id: pipelineId, is_active: isActive })
    .eq('id', id)
    .eq('organization_id', organizationId)
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: user.id,
    action: 'update',
    table_name: 'webhook_routes',
    record_id: id,
    diff: { pipeline_id: pipelineId, is_active: isActive },
  })

  revalidatePath('/configuracoes/webhooks')
}

export async function deleteWebhookRoute(id: string) {
  const { supabase, user, organizationId } = await requireAdminMaster()

  const { error } = await supabase
    .from('webhook_routes')
    .delete()
    .eq('id', id)
    .eq('organization_id', organizationId)
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: user.id,
    action: 'delete',
    table_name: 'webhook_routes',
    record_id: id,
    diff: {},
  })

  revalidatePath('/configuracoes/webhooks')
}
