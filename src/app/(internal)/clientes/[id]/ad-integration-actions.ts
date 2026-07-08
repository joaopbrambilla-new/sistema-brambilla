'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { signOAuthState } from '@/lib/ads/oauth'
import { writeAuditLog } from '@/lib/audit'
import type { AppMetadata, UserRole } from '@/types/database'

const MANAGER_ROLES: UserRole[] = ['admin_master', 'gestor']

async function getManagerContext() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')
  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') throw new Error('Acesso negado')
  if (!MANAGER_ROLES.includes(metadata.role as UserRole)) {
    throw new Error('Acesso negado: apenas admin_master e gestor podem gerenciar integrações')
  }
  return { actorId: user.id, organizationId: metadata.organization_id, supabase }
}

export async function getAdAuthUrl(
  clientId: string,
  platform: 'google_ads' | 'meta',
): Promise<string> {
  const { organizationId, supabase } = await getManagerContext()

  // Verify client belongs to org
  const { data: client } = await supabase
    .from('clients')
    .select('id')
    .eq('id', clientId)
    .eq('organization_id', organizationId)
    .is('deleted_at', null)
    .single()
  if (!client) throw new Error('Cliente inválido')

  const state = signOAuthState({ clientId, organizationId })
  const appUrl = process.env.NEXT_PUBLIC_APP_URL
  if (!appUrl) throw new Error('NEXT_PUBLIC_APP_URL não configurado')

  if (platform === 'google_ads') {
    const clientId_ = process.env.GOOGLE_ADS_CLIENT_ID
    if (!clientId_) throw new Error('GOOGLE_ADS_CLIENT_ID não configurado')
    const redirectUri = encodeURIComponent(`${appUrl}/api/ads/callback/google`)
    const scope = encodeURIComponent('https://www.googleapis.com/auth/adwords')
    return `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId_}&redirect_uri=${redirectUri}&response_type=code&scope=${scope}&access_type=offline&prompt=consent&state=${state}`
  }

  // meta
  const metaAppId = process.env.META_APP_ID
  if (!metaAppId) throw new Error('META_APP_ID não configurado')
  const redirectUri = encodeURIComponent(`${appUrl}/api/ads/callback/meta`)
  const scope = encodeURIComponent('ads_read,ads_management')
  return `https://www.facebook.com/v20.0/dialog/oauth?client_id=${metaAppId}&redirect_uri=${redirectUri}&scope=${scope}&state=${state}&response_type=code`
}

export async function disconnectAdIntegration(integrationId: string): Promise<void> {
  const { actorId, organizationId, supabase } = await getManagerContext()

  const { data: integration, error: fetchError } = await supabase
    .from('ad_integrations')
    .select('id, client_id, platform')
    .eq('id', integrationId)
    .eq('organization_id', organizationId)
    .single()
  if (fetchError || !integration) throw new Error('Integração não encontrada')

  const { error } = await supabase
    .from('ad_integrations')
    .delete()
    .eq('id', integrationId)
    .eq('organization_id', organizationId)
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'delete',
    table_name: 'ad_integrations',
    record_id: integrationId,
    diff: { platform: integration.platform, client_id: integration.client_id },
  })

  revalidatePath(`/clientes/${integration.client_id}`)
  revalidatePath('/relatorios')
}
