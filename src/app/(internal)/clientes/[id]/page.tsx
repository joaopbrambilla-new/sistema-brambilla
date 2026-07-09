import { createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import Link from 'next/link'
import type { AppMetadata } from '@/types/database'
import KnowledgeBlocksPanel from '@/components/clientes/KnowledgeBlocksPanel'
import CredentialsPanel from '@/components/clientes/CredentialsPanel'
import AdIntegrationsPanel from '@/components/clientes/AdIntegrationsPanel'
import AnotacoesPanel from '@/components/clientes/AnotacoesPanel'
import ArchiveClientButton from '@/components/clientes/ArchiveClientButton'

interface Props {
  params: { id: string }
}

const RISCO_LABELS: Record<string, string> = {
  baixo: 'Baixo',
  atencao: 'Atenção',
  problema: 'Problema',
  sem_vendas: 'Sem vendas',
}

const RISCO_COLORS: Record<string, string> = {
  baixo: 'bg-green-100 text-green-700',
  atencao: 'bg-yellow-100 text-yellow-700',
  problema: 'bg-red-100 text-red-700',
  sem_vendas: 'bg-orange-100 text-orange-700',
}

export default async function ClienteDetailPage({ params }: Props) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') redirect('/pipeline')

  const [clientResult, blocksResult, credentialsResult, integrationsResult, anotacoesResult] = await Promise.all([
    supabase
      .from('clients')
      .select(
        'id, name, status, media_budget, platforms, account_links, has_external_crm, gestor_id, social_media_id, supervisor_id, situacao_operacional, risco_nivel, risco_motivo, forma_pagamento, whatsapp_leads, link_site, link_conta_google, link_conta_meta, verba_google, verba_meta',
      )
      .eq('id', params.id)
      .single(),
    supabase
      .from('knowledge_blocks')
      .select('id, organization_id, client_id, block_type, title, content, position, created_at, updated_at')
      .eq('client_id', params.id)
      .order('position'),
    supabase
      .from('client_credentials')
      .select('id, organization_id, client_id, label, username, notes, created_at, updated_at')
      .eq('client_id', params.id)
      .order('label'),
    supabase
      .from('ad_integrations')
      .select('id, platform, account_id, token_expires_at, last_refreshed_at, created_at, updated_at, organization_id, client_id')
      .eq('client_id', params.id),
    supabase
      .from('cliente_anotacoes')
      .select('id, organization_id, client_id, autor_id, texto, created_at, autor:profiles!autor_id(full_name)')
      .eq('client_id', params.id)
      .eq('organization_id', metadata.organization_id)
      .order('created_at', { ascending: false }),
  ])

  if (clientResult.error || !clientResult.data) notFound()
  const client = clientResult.data

  const role = metadata.role ?? null
  const canManage = role !== null && (['admin_master', 'gestor'] as Array<typeof role>).includes(role)

  // Normalize autor join (Supabase may return array for FK joins)
  type RawAutor = { full_name: string | null }
  const anotacoes = (anotacoesResult.data ?? []).map(a => {
    const raw = a.autor as unknown as RawAutor[] | RawAutor | null
    const autor = Array.isArray(raw) ? (raw[0] ?? null) : raw
    return { ...a, autor }
  })

  const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })

  return (
    <div className="p-6 space-y-6 max-w-4xl">
      {/* ── Cabeçalho ── */}
      <div className="flex items-start justify-between">
        <div>
          <Link href="/clientes" className="text-sm text-gray-500 hover:text-gray-700">
            ← Clientes
          </Link>
          <h1 className="text-2xl font-bold mt-1">{client.name}</h1>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <span className="text-sm text-gray-500">
              {client.status === 'active' ? 'Ativo' : 'Inativo'}
            </span>
            {client.situacao_operacional && (
              <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${client.situacao_operacional === 'rodando' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                {client.situacao_operacional === 'rodando' ? 'Rodando' : 'Pausado'}
              </span>
            )}
            {client.risco_nivel && (
              <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${RISCO_COLORS[client.risco_nivel]}`}>
                Risco: {RISCO_LABELS[client.risco_nivel]}
                {client.risco_motivo ? ` — ${client.risco_motivo}` : ''}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {canManage && (
            <ArchiveClientButton clientId={params.id} clientName={client.name} />
          )}
          <Link
            href={`/clientes/${params.id}/editar`}
            className="border px-4 py-2 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Editar Ficha
          </Link>
        </div>
      </div>

      {/* ── Infos operacionais rápidas ── */}
      {(client.whatsapp_leads || client.link_site || client.link_conta_google || client.link_conta_meta || client.verba_google || client.verba_meta) && (
        <div className="border rounded-lg bg-white p-4">
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">Acesso rápido</h2>
          <div className="flex flex-wrap gap-4">
            {client.whatsapp_leads && (
              <div>
                <p className="text-xs text-gray-400 mb-0.5">WhatsApp leads</p>
                <a
                  href={`https://wa.me/${client.whatsapp_leads.replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-medium text-green-700 hover:underline"
                >
                  {client.whatsapp_leads} ↗
                </a>
              </div>
            )}
            {client.link_site && (
              <div>
                <p className="text-xs text-gray-400 mb-0.5">Site</p>
                <a href={client.link_site} target="_blank" rel="noopener noreferrer"
                  className="text-sm font-medium text-indigo-600 hover:underline">
                  {(() => { try { return new URL(client.link_site).hostname } catch { return client.link_site } })()} ↗
                </a>
              </div>
            )}
            {client.link_conta_google && (
              <div>
                <p className="text-xs text-gray-400 mb-0.5">Google Ads</p>
                <a href={client.link_conta_google} target="_blank" rel="noopener noreferrer"
                  className="text-sm font-medium text-green-700 hover:underline">
                  Abrir conta ↗
                </a>
              </div>
            )}
            {client.link_conta_meta && (
              <div>
                <p className="text-xs text-gray-400 mb-0.5">Meta Ads</p>
                <a href={client.link_conta_meta} target="_blank" rel="noopener noreferrer"
                  className="text-sm font-medium text-blue-700 hover:underline">
                  Abrir conta ↗
                </a>
              </div>
            )}
            {(client.verba_google || client.verba_meta) && (
              <div>
                <p className="text-xs text-gray-400 mb-0.5">Verbas</p>
                <p className="text-sm font-medium text-gray-700">
                  {client.verba_google ? `G ${BRL.format(client.verba_google)}` : ''}
                  {client.verba_google && client.verba_meta ? ' · ' : ''}
                  {client.verba_meta ? `M ${BRL.format(client.verba_meta)}` : ''}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Anotações ── */}
      <AnotacoesPanel
        clientId={params.id}
        anotacoes={anotacoes}
      />

      {/* ── Blocos de conhecimento ── */}
      <KnowledgeBlocksPanel
        clientId={params.id}
        blocks={blocksResult.data ?? []}
      />

      <CredentialsPanel
        clientId={params.id}
        credentials={credentialsResult.data ?? []}
      />

      <AdIntegrationsPanel
        clientId={params.id}
        integrations={integrationsResult.data ?? []}
        canManage={canManage}
      />
    </div>
  )
}
