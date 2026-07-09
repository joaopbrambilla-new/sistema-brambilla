import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { encrypt } from '@/lib/crypto'
import { verifyOAuthState } from '@/lib/ads/oauth'
import { writeAuditLog } from '@/lib/audit'
import { getOrgSecret } from '@/lib/org-secrets'

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const code = searchParams.get('code')
  const rawState = searchParams.get('state')
  const errorParam = searchParams.get('error')

  if (errorParam) {
    return NextResponse.redirect(new URL('/clientes?error=meta_oauth_denied', request.url))
  }
  if (!code || !rawState) {
    return NextResponse.redirect(new URL('/clientes?error=meta_oauth_invalid', request.url))
  }

  const state = decodeURIComponent(rawState)

  let clientId: string
  let organizationId: string
  try {
    ;({ clientId, organizationId } = verifyOAuthState(state))
  } catch {
    return NextResponse.redirect(new URL('/clientes?error=meta_oauth_state', request.url))
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL
  const [metaAppId, metaAppSecret] = await Promise.all([
    getOrgSecret(organizationId, 'meta_app_id', process.env.META_APP_ID),
    getOrgSecret(organizationId, 'meta_app_secret', process.env.META_APP_SECRET),
  ])
  if (!appUrl || !metaAppId || !metaAppSecret) {
    return NextResponse.redirect(new URL('/clientes?error=config', request.url))
  }

  const redirectUri = encodeURIComponent(`${appUrl}/api/ads/callback/meta`)

  // Step 1: Exchange code for short-lived token
  const shortRes = await fetch(
    `https://graph.facebook.com/v20.0/oauth/access_token?client_id=${metaAppId}&redirect_uri=${redirectUri}&client_secret=${metaAppSecret}&code=${code}`
  )
  const shortData = await shortRes.json() as {
    access_token?: string
    token_type?: string
    error?: { message: string }
  }
  if (!shortRes.ok || !shortData.access_token) {
    console.error('[meta-oauth] short token exchange failed:', shortData.error)
    return NextResponse.redirect(new URL(`/clientes/${clientId}?error=meta_token`, request.url))
  }

  // Step 2: Exchange short-lived for long-lived token (60 days)
  const longRes = await fetch(
    `https://graph.facebook.com/v20.0/oauth/access_token?grant_type=fb_exchange_token&client_id=${metaAppId}&client_secret=${metaAppSecret}&fb_exchange_token=${shortData.access_token}`
  )
  const longData = await longRes.json() as {
    access_token?: string
    expires_in?: number
    error?: { message: string }
  }
  if (!longRes.ok || !longData.access_token) {
    console.error('[meta-oauth] long token exchange failed:', longData.error)
    return NextResponse.redirect(new URL(`/clientes/${clientId}?error=meta_token`, request.url))
  }

  const expiresAt = new Date(
    Date.now() + (longData.expires_in ?? 60 * 24 * 60 * 60) * 1000
  ).toISOString()

  // Fetch ad accounts
  const accountsRes = await fetch(
    `https://graph.facebook.com/v20.0/me/adaccounts?fields=id,name&access_token=${longData.access_token}`
  )
  const accountsData = await accountsRes.json() as { data?: Array<{ id: string; name: string }> }
  // Take first ad account; strip "act_" prefix for storage
  const rawAccountId: string = accountsData.data?.[0]?.id ?? 'unknown'
  const accountId = rawAccountId.replace('act_', '')

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const actorId = user?.id ?? 'system'

  // Upsert integration (one per client per platform)
  const { data: existing } = await supabase
    .from('ad_integrations')
    .select('id')
    .eq('client_id', clientId)
    .eq('organization_id', organizationId)
    .eq('platform', 'meta')
    .maybeSingle()

  const encryptedToken = encrypt(longData.access_token)

  if (existing) {
    const { error: updateError } = await supabase
      .from('ad_integrations')
      .update({
        account_id: accountId,
        access_token_encrypted: encryptedToken,
        refresh_token_encrypted: null,
        token_expires_at: expiresAt,
        last_refreshed_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
    if (updateError) {
      console.error('[ads/meta callback] token update failed:', updateError.message)
      return NextResponse.redirect(new URL(`${appUrl}/clientes/${clientId}?error=db`, request.url))
    }
    await writeAuditLog({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'update',
      table_name: 'ad_integrations',
      record_id: existing.id,
      diff: { platform: 'meta', reconnected: true },
    })
  } else {
    const { data: inserted, error: insertError } = await supabase
      .from('ad_integrations')
      .insert({
        organization_id: organizationId,
        client_id: clientId,
        platform: 'meta',
        account_id: accountId,
        access_token_encrypted: encryptedToken,
        refresh_token_encrypted: null,
        token_expires_at: expiresAt,
        last_refreshed_at: new Date().toISOString(),
      })
      .select('id')
      .single()
    if (insertError || !inserted) {
      console.error('[ads/meta callback] insert failed:', insertError?.message)
      return NextResponse.redirect(new URL(`${appUrl}/clientes/${clientId}?error=db`, request.url))
    }
    await writeAuditLog({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'insert',
      table_name: 'ad_integrations',
      record_id: inserted.id,
      diff: { platform: 'meta', client_id: clientId },
    })
  }

  return NextResponse.redirect(new URL(`/clientes/${clientId}?connected=meta`, request.url))
}
