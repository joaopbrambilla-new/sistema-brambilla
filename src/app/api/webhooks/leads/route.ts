import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { writeAuditLog } from '@/lib/audit'

type WebhookSource = 'meta' | 'google' | 'make' | 'manual'

// Map inbound webhook source → leads.source enum (CHECK: 'meta_lead_ads', 'google_ads', 'manual')
function mapLeadSource(source: WebhookSource | undefined): 'meta_lead_ads' | 'google_ads' | 'manual' | null {
  if (source === 'meta') return 'meta_lead_ads'
  if (source === 'google') return 'google_ads'
  if (source === 'manual') return 'manual'
  return null
}

// leads.ad_platform CHECK: 'meta', 'google'
function normalizeAdPlatform(platform: string | undefined): 'meta' | 'google' | null {
  return platform === 'meta' || platform === 'google' ? platform : null
}

export async function POST(request: NextRequest) {
  // Auth via header secreto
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

  // Resolver organization_id: query param > header > env var legado
  const organizationId =
    request.nextUrl.searchParams.get('organization_id') ||
    request.headers.get('x-org-token') ||
    process.env.WEBHOOK_ORG_ID

  if (!organizationId) {
    return NextResponse.json({ error: 'organization_id required' }, { status: 400 })
  }

  const admin = createAdminClient()

  // Validar que a organização existe antes de qualquer insert
  const { data: org } = await admin
    .from('organizations')
    .select('id')
    .eq('id', organizationId)
    .maybeSingle()

  if (!org) {
    return NextResponse.json({ error: 'Organization not found' }, { status: 404 })
  }

  const {
    source,
    external_id,
    name,
    email,
    phone,
    campaign_id,
    ad_platform,
    pipeline_id: bodyPipelineId,
  } = body as {
    source?: WebhookSource
    external_id?: string
    name?: string
    email?: string
    phone?: string
    campaign_id?: string
    ad_platform?: string
    pipeline_id?: string
  }

  if (!name && !phone) {
    return NextResponse.json({ error: 'name or phone required' }, { status: 400 })
  }

  const ALLOWED_SOURCES: WebhookSource[] = ['meta', 'google', 'make', 'manual']
  if (source !== undefined && !ALLOWED_SOURCES.includes(source)) {
    return NextResponse.json(
      { error: `Invalid source. Allowed: ${ALLOWED_SOURCES.join(', ')}` },
      { status: 400 },
    )
  }

  // Gravar raw_lead imediatamente com status=pending
  // raw_leads.source e external_id são NOT NULL — usar fallback quando ausentes
  const rawSource: WebhookSource = source ?? 'manual'
  const rawExternalId = external_id ?? `local_${crypto.randomUUID()}`

  const { data: rawLead, error: rawError } = await admin
    .from('raw_leads')
    .insert({
      organization_id: organizationId,
      source: rawSource,
      external_id: rawExternalId,
      payload: body,
      status: 'pending',
    })
    .select('id')
    .single()

  if (rawError || !rawLead) {
    // Se for duplicata de external_id, retornar 200 idempotente
    if (rawError?.code === '23505') {
      return NextResponse.json({ ok: true, duplicate: true })
    }
    return NextResponse.json({ error: rawError?.message ?? 'raw_lead insert failed' }, { status: 500 })
  }

  const rawLeadId = rawLead.id

  async function markRawLead(status: 'processed' | 'error', errorMessage?: string) {
    await admin
      .from('raw_leads')
      .update({ status, error_message: errorMessage ?? null })
      .eq('id', rawLeadId)
  }

  // Resolver pipeline: webhook_routes > body pipeline_id > erro
  let resolvedPipelineId = bodyPipelineId ?? null

  if (source) {
    const { data: route } = await admin
      .from('webhook_routes')
      .select('pipeline_id')
      .eq('organization_id', organizationId)
      .eq('source', source)
      .eq('is_active', true)
      .single()

    if (route) resolvedPipelineId = route.pipeline_id
  }

  if (!resolvedPipelineId) {
    await markRawLead('error', 'Nenhuma rota de webhook configurada para esta fonte')
    return NextResponse.json({ error: 'No webhook route configured for this source' }, { status: 422 })
  }

  // Verificar que pipeline pertence à organização
  const { data: pipeline, error: pipelineError } = await admin
    .from('pipelines')
    .select('id')
    .eq('id', resolvedPipelineId)
    .eq('organization_id', organizationId)
    .single()

  if (pipelineError || !pipeline) {
    await markRawLead('error', 'Pipeline não encontrado ou sem permissão')
    return NextResponse.json({ error: 'Pipeline not found' }, { status: 404 })
  }

  // Buscar primeiro stage do pipeline
  const { data: firstStage } = await admin
    .from('pipeline_stages')
    .select('id')
    .eq('pipeline_id', resolvedPipelineId)
    .order('position')
    .limit(1)
    .single()

  if (!firstStage) {
    await markRawLead('error', 'Pipeline sem stages configurados')
    return NextResponse.json({ error: 'Pipeline has no stages' }, { status: 422 })
  }

  // Inserir lead — mapear source para o enum aceito por leads.source
  const { data: lead, error: leadError } = await admin
    .from('leads')
    .insert({
      organization_id: organizationId,
      pipeline_id: resolvedPipelineId,
      stage_id: firstStage.id,
      name: (name ?? phone ?? 'Lead sem nome').slice(0, 200),
      email: email ?? null,
      phone: phone ?? null,
      source: mapLeadSource(source),
      campaign_id: campaign_id ?? null,
      ad_platform: normalizeAdPlatform(ad_platform),
    })
    .select('id')
    .single()

  if (leadError) {
    await markRawLead('error', leadError.message)
    return NextResponse.json({ error: leadError.message }, { status: 500 })
  }

  await markRawLead('processed')

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: null,
    action: 'insert',
    table_name: 'leads',
    record_id: lead.id,
    diff: { source, name, via: 'webhook' },
  })

  return NextResponse.json({ ok: true, lead_id: lead.id })
}
