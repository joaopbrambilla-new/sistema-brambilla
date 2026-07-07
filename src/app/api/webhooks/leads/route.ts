import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

export async function POST(request: NextRequest) {
  const secret = request.headers.get('x-webhook-secret')
  if (!secret || secret !== process.env.WEBHOOK_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const { source, external_id, pipeline_id, name, email, phone, campaign_id, ad_platform } = body as {
    source: 'meta' | 'google' | 'make'
    external_id: string
    pipeline_id: string
    name: string
    email?: string
    phone?: string
    campaign_id?: string
    ad_platform?: string
  }

  if (!source || !external_id || !pipeline_id || !name) {
    return NextResponse.json(
      { error: 'source, external_id, pipeline_id and name are required' },
      { status: 400 }
    )
  }

  const organizationId = process.env.WEBHOOK_ORG_ID
  if (!organizationId) {
    return NextResponse.json({ error: 'WEBHOOK_ORG_ID not configured' }, { status: 500 })
  }

  const admin = createAdminClient()

  // Idempotency: insert webhook_events first — unique (org, source, external_id)
  const { error: idempotencyError } = await admin.from('webhook_events').insert({
    organization_id: organizationId,
    source,
    external_id,
    payload: body,
  })

  if (idempotencyError) {
    if (idempotencyError.code === '23505') {
      // Already processed — return 200 so the caller doesn't retry
      return NextResponse.json({ ok: true, duplicate: true })
    }
    return NextResponse.json({ error: idempotencyError.message }, { status: 500 })
  }

  // Get first stage of the target pipeline (lowest position)
  const { data: stage, error: stageError } = await admin
    .from('pipeline_stages')
    .select('id')
    .eq('pipeline_id', pipeline_id)
    .order('position', { ascending: true })
    .limit(1)
    .single()

  if (stageError || !stage) {
    return NextResponse.json({ error: 'Pipeline or first stage not found' }, { status: 422 })
  }

  const { data: lead, error: leadError } = await admin.from('leads').insert({
    organization_id: organizationId,
    pipeline_id,
    stage_id: stage.id,
    name,
    email: email ?? null,
    phone: phone ?? null,
    source: ['meta', 'google', 'make'].includes(source) ? null : source,
    campaign_id: campaign_id ?? null,
    ad_platform: ad_platform ?? null,
  }).select('id').single()

  if (leadError) {
    return NextResponse.json({ error: leadError.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true, lead_id: lead.id })
}
