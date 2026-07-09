import { encrypt, decrypt } from '@/lib/crypto'
import { createClient } from '@/lib/supabase/server'
import { getOrgSecret } from '@/lib/org-secrets'
import type { AdIntegrationWithTokens } from '@/types/database'
import type { AdsReport } from './google'

async function refreshMetaTokenIfNeeded(integration: AdIntegrationWithTokens): Promise<string> {
  const currentToken = decrypt(integration.access_token_encrypted)

  const expiresAt = integration.token_expires_at
    ? new Date(integration.token_expires_at).getTime()
    : 0
  const needsRefresh = Date.now() >= expiresAt - 5 * 60 * 1000

  if (!needsRefresh) return currentToken

  // Meta issues long-lived tokens (60 days) that can be exchanged for a new one.
  // refresh_token_encrypted is null for Meta — refresh uses the access token itself.
  const [metaAppId, metaAppSecret] = await Promise.all([
    getOrgSecret(integration.organization_id, 'meta_app_id', process.env.META_APP_ID),
    getOrgSecret(integration.organization_id, 'meta_app_secret', process.env.META_APP_SECRET),
  ])
  if (!metaAppId || !metaAppSecret) throw new Error('Meta Ads OAuth credentials not configured')

  const res = await fetch(
    `https://graph.facebook.com/v20.0/oauth/access_token?grant_type=fb_exchange_token&client_id=${metaAppId}&client_secret=${metaAppSecret}&fb_exchange_token=${currentToken}`
  )
  const data = await res.json()
  if (!res.ok || !data.access_token) {
    throw new Error(`Meta token refresh failed: ${data.error?.message ?? 'unknown error'}`)
  }

  const newExpiresAt = new Date(
    Date.now() + (data.expires_in ?? 60 * 24 * 60 * 60) * 1000
  ).toISOString()
  const encryptedToken = encrypt(data.access_token)
  const supabase = await createClient()
  const { error: updateError } = await supabase
    .from('ad_integrations')
    .update({
      access_token_encrypted: encryptedToken,
      token_expires_at: newExpiresAt,
      last_refreshed_at: new Date().toISOString(),
    })
    .eq('id', integration.id)
  if (updateError) {
    console.error('[ads] Meta token refresh DB update failed:', updateError.message)
    // don't throw — proceed with in-memory token even if DB write failed
  }

  return data.access_token as string
}

function getMetaDateParams(period: '7d' | '30d' | '90d'): Record<string, string> {
  if (period === '7d') return { date_preset: 'last_7d' }
  if (period === '30d') return { date_preset: 'last_30d' }
  const endDate = new Date().toISOString().split('T')[0]
  const startDate = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  return { time_range: JSON.stringify({ since: startDate, until: endDate }) }
}

export async function fetchMetaMetrics(
  integration: AdIntegrationWithTokens,
  period: '7d' | '30d' | '90d',
): Promise<AdsReport> {
  const accessToken = await refreshMetaTokenIfNeeded(integration)
  const adAccountId = `act_${integration.account_id}`
  const dateParams = getMetaDateParams(period)
  const fields = 'campaign_id,campaign_name,impressions,clicks,spend,ctr,cpc,actions'

  const params = new URLSearchParams({
    level: 'campaign',
    fields,
    access_token: accessToken,
    ...dateParams,
  })

  const res = await fetch(
    `https://graph.facebook.com/v20.0/${adAccountId}/insights?${params.toString()}`
  )
  const data = await res.json()
  if (!res.ok) {
    throw new Error(`Meta API error: ${data.error?.message ?? JSON.stringify(data)}`)
  }

  const rows = ((data.data ?? []) as Record<string, unknown>[]).map(r => {
    const actions = (r.actions as { action_type: string; value: string }[] | undefined) ?? []
    const conversions = actions
      .filter(a => ['purchase', 'lead', 'complete_registration'].includes(a.action_type))
      .reduce((sum, a) => sum + Number(a.value ?? 0), 0)
    const impressions = Number(r.impressions ?? 0)
    const spend = parseFloat(String(r.spend ?? '0'))
    return {
      campaignId: String(r.campaign_id ?? ''),
      campaignName: String(r.campaign_name ?? ''),
      impressions,
      clicks: Number(r.clicks ?? 0),
      spend,
      conversions,
      ctr: parseFloat(String(r.ctr ?? '0')),
      cpc: parseFloat(String(r.cpc ?? '0')),
      cpm: impressions > 0 ? (spend / impressions) * 1000 : 0,
    }
  })

  const totals = rows.reduce(
    (acc, r) => ({
      impressions: acc.impressions + r.impressions,
      clicks: acc.clicks + r.clicks,
      spend: acc.spend + r.spend,
      conversions: acc.conversions + r.conversions,
    }),
    { impressions: 0, clicks: 0, spend: 0, conversions: 0 }
  )

  return { platform: 'meta', accountId: integration.account_id, period, rows, totals }
}
