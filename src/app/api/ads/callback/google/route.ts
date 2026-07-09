import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { encrypt } from '@/lib/crypto'
import { verifyOAuthState } from '@/lib/ads/oauth'
import { writeAuditLog } from '@/lib/audit'
import { getOrgSecret } from '@/lib/org-secrets'

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const code = searchParams.get('code')
  const state = searchParams.get('state')
  const errorParam = searchParams.get('error')

  if (errorParam) {
    return NextResponse.redirect(new URL('/clientes?error=google_oauth_denied', request.url))
  }
  if (!code || !state) {
    return NextResponse.redirect(new URL('/clientes?error=google_oauth_invalid', request.url))
  }

  let clientId: string
  let organizationId: string
  try {
    ;({ clientId, organizationId } = verifyOAuthState(state))
  } catch {
    return NextResponse.redirect(new URL('/clientes?error=google_oauth_state', request.url))
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL
  const [googleClientId, googleClientSecret] = await Promise.all([
    getOrgSecret(organizationId, 'google_ads_client_id', process.env.GOOGLE_ADS_CLIENT_ID),
    getOrgSecret(organizationId, 'google_ads_client_secret', process.env.GOOGLE_ADS_CLIENT_SECRET),
  ])
  if (!appUrl || !googleClientId || !googleClientSecret) {
    return NextResponse.redirect(new URL('/clientes?error=config', request.url))
  }

  // Exchange code for tokens
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: googleClientId,
      client_secret: googleClientSecret,
      redirect_uri: `${appUrl}/api/ads/callback/google`,
      grant_type: 'authorization_code',
    }),
  })
  const tokenData = await tokenRes.json() as {
    access_token?: string
    refresh_token?: string
    expires_in?: number
    error?: string
  }
  if (!tokenRes.ok || !tokenData.access_token || !tokenData.refresh_token) {
    console.error('[google-oauth] token exchange failed:', tokenData.error)
    return NextResponse.redirect(new URL(`/clientes/${clientId}?error=google_token`, request.url))
  }

  const expiresAt = new Date(Date.now() + (tokenData.expires_in ?? 3600) * 1000).toISOString()

  // Fetch customer ID from Google Ads (use /customers:listAccessibleCustomers)
  const customersRes = await fetch(
    'https://googleads.googleapis.com/v17/customers:listAccessibleCustomers',
    {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        'developer-token': process.env.GOOGLE_ADS_DEVELOPER_TOKEN ?? '',
      },
    }
  )
  const customersData = await customersRes.json() as { resourceNames?: string[] }
  // Take the first accessible customer ID (strip "customers/" prefix)
  const resourceName: string | undefined = customersData.resourceNames?.[0]
  const accountId = resourceName ? resourceName.replace('customers/', '') : 'unknown'

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const actorId = user?.id ?? 'system'

  // Upsert integration (one per client per platform)
  const { data: existing } = await supabase
    .from('ad_integrations')
    .select('id')
    .eq('client_id', clientId)
    .eq('organization_id', organizationId)
    .eq('platform', 'google_ads')
    .single()

  if (existing) {
    const { error: updateError } = await supabase
      .from('ad_integrations')
      .update({
        account_id: accountId,
        access_token_encrypted: encrypt(tokenData.access_token),
        refresh_token_encrypted: encrypt(tokenData.refresh_token),
        token_expires_at: expiresAt,
        last_refreshed_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
    if (updateError) {
      console.error('[ads/google callback] token update failed:', updateError.message)
      return NextResponse.redirect(new URL(`${appUrl}/clientes/${clientId}?error=db`, request.url))
    }
    await writeAuditLog({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'update',
      table_name: 'ad_integrations',
      record_id: existing.id,
      diff: { platform: 'google_ads', reconnected: true },
    })
  } else {
    const { data: inserted, error: insertError } = await supabase
      .from('ad_integrations')
      .insert({
        organization_id: organizationId,
        client_id: clientId,
        platform: 'google_ads',
        account_id: accountId,
        access_token_encrypted: encrypt(tokenData.access_token),
        refresh_token_encrypted: encrypt(tokenData.refresh_token),
        token_expires_at: expiresAt,
        last_refreshed_at: new Date().toISOString(),
      })
      .select('id')
      .single()
    if (insertError || !inserted) {
      console.error('[ads/google callback] insert failed:', insertError?.message)
      return NextResponse.redirect(new URL(`${appUrl}/clientes/${clientId}?error=db`, request.url))
    }
    await writeAuditLog({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'insert',
      table_name: 'ad_integrations',
      record_id: inserted.id,
      diff: { platform: 'google_ads', client_id: clientId },
    })
  }

  return NextResponse.redirect(new URL(`/clientes/${clientId}?connected=google`, request.url))
}
