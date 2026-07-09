import { encrypt, decrypt } from '@/lib/crypto'
import { createClient } from '@/lib/supabase/server'
import { getOrgSecret } from '@/lib/org-secrets'
import type { AdIntegrationWithTokens } from '@/types/database'

interface AdsMetricRow {
  campaignId: string
  campaignName: string
  impressions: number
  clicks: number
  spend: number
  conversions: number
  ctr: number
  cpc: number
  cpm: number
}

export interface AdsReport {
  platform: 'google_ads' | 'meta'
  accountId: string
  period: string
  rows: AdsMetricRow[]
  totals: { impressions: number; clicks: number; spend: number; conversions: number }
}

async function refreshGoogleTokenIfNeeded(integration: AdIntegrationWithTokens): Promise<string> {
  const expiresAt = integration.token_expires_at
    ? new Date(integration.token_expires_at).getTime()
    : 0
  const needsRefresh = Date.now() >= expiresAt - 5 * 60 * 1000

  if (!needsRefresh) {
    return decrypt(integration.access_token_encrypted)
  }

  const [googleClientId, googleClientSecret] = await Promise.all([
    getOrgSecret(integration.organization_id, 'google_ads_client_id', process.env.GOOGLE_ADS_CLIENT_ID),
    getOrgSecret(integration.organization_id, 'google_ads_client_secret', process.env.GOOGLE_ADS_CLIENT_SECRET),
  ])
  if (!googleClientId || !googleClientSecret) throw new Error('Google Ads OAuth credentials not configured')

  const refreshToken = decrypt(integration.refresh_token_encrypted)
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: googleClientId,
      client_secret: googleClientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  })
  const data = await res.json()
  if (!res.ok || !data.access_token) {
    throw new Error(`Google Ads token refresh failed: ${data.error ?? 'unknown error'}`)
  }

  const newExpiresAt = new Date(Date.now() + data.expires_in * 1000).toISOString()
  const supabase = await createClient()
  const { error: updateError } = await supabase
    .from('ad_integrations')
    .update({
      access_token_encrypted: encrypt(data.access_token),
      token_expires_at: newExpiresAt,
      last_refreshed_at: new Date().toISOString(),
    })
    .eq('id', integration.id)
  if (updateError) {
    console.error('[ads] token refresh DB update failed:', updateError.message)
    // don't throw — proceed with the in-memory token even if DB write failed
  }

  return data.access_token as string
}

function getGaqlDateClause(period: '7d' | '30d' | '90d'): string {
  if (period === '7d') return 'segments.date DURING LAST_7_DAYS'
  if (period === '30d') return 'segments.date DURING LAST_30_DAYS'
  const endDate = new Date().toISOString().split('T')[0]
  const startDate = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  return `segments.date BETWEEN '${startDate}' AND '${endDate}'`
}

export async function fetchGoogleAdsMetrics(
  integration: AdIntegrationWithTokens,
  period: '7d' | '30d' | '90d',
): Promise<AdsReport> {
  const accessToken = await refreshGoogleTokenIfNeeded(integration)
  const devToken = process.env.GOOGLE_ADS_DEVELOPER_TOKEN
  if (!devToken) throw new Error('GOOGLE_ADS_DEVELOPER_TOKEN não configurado')

  const query = `
    SELECT
      campaign.id,
      campaign.name,
      metrics.impressions,
      metrics.clicks,
      metrics.cost_micros,
      metrics.conversions,
      metrics.ctr,
      metrics.average_cpc
    FROM campaign
    WHERE ${getGaqlDateClause(period)}
      AND campaign.status != 'REMOVED'
    ORDER BY metrics.cost_micros DESC
  `

  const res = await fetch(
    `https://googleads.googleapis.com/v17/customers/${integration.account_id}/googleAds:search`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'developer-token': devToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query }),
    }
  )
  const data = await res.json()
  if (!res.ok) {
    throw new Error(`Google Ads API error: ${data.error?.message ?? JSON.stringify(data)}`)
  }

  const rows: AdsMetricRow[] = (data.results ?? []).map((r: Record<string, unknown>) => {
    const metrics = r.metrics as Record<string, unknown>
    const campaign = r.campaign as Record<string, unknown>
    const impressions = Number(metrics.impressions ?? 0)
    const clicks = Number(metrics.clicks ?? 0)
    const costMicros = Number(metrics.costMicros ?? 0)
    const spend = costMicros / 1_000_000
    return {
      campaignId: String(campaign.id ?? ''),
      campaignName: String(campaign.name ?? ''),
      impressions,
      clicks,
      spend,
      conversions: Number(metrics.conversions ?? 0),
      ctr: Number(metrics.ctr ?? 0) * 100,
      cpc: Number(metrics.averageCpc ?? 0) / 1_000_000,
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

  return { platform: 'google_ads', accountId: integration.account_id, period, rows, totals }
}
