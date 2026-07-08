import { createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import Link from 'next/link'
import type { AppMetadata } from '@/types/database'
import KnowledgeBlocksPanel from '@/components/clientes/KnowledgeBlocksPanel'
import CredentialsPanel from '@/components/clientes/CredentialsPanel'
import AdIntegrationsPanel from '@/components/clientes/AdIntegrationsPanel'

interface Props {
  params: { id: string }
}

export default async function ClienteDetailPage({ params }: Props) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') redirect('/pipeline')

  const [clientResult, blocksResult, credentialsResult, integrationsResult] = await Promise.all([
    supabase
      .from('clients')
      .select(
        'id, name, status, media_budget, platforms, account_links, has_external_crm, gestor_id, social_media_id, supervisor_id',
      )
      .eq('id', params.id)
      .single(),
    supabase
      .from('knowledge_blocks')
      .select(
        'id, organization_id, client_id, block_type, title, content, position, created_at, updated_at',
      )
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
      .eq('client_id', params.id)
      .is('deleted_at', null),
  ])

  if (clientResult.error || !clientResult.data) notFound()
  const client = clientResult.data

  const role = metadata.role ?? null
  const canManage = role !== null && (['admin_master', 'gestor'] as Array<typeof role>).includes(role)

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <Link href="/clientes" className="text-sm text-gray-500 hover:text-gray-700">
            ← Clientes
          </Link>
          <h1 className="text-2xl font-bold mt-1">{client.name}</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {client.status === 'active' ? 'Ativo' : 'Inativo'}
            {client.media_budget != null
              ? ` · R$ ${Number(client.media_budget).toLocaleString('pt-BR')}`
              : ''}
            {client.platforms?.length ? ` · ${client.platforms.join(', ')}` : ''}
          </p>
        </div>
        <Link
          href={`/clientes/${params.id}/editar`}
          className="border px-4 py-2 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50 shrink-0"
        >
          Editar Ficha
        </Link>
      </div>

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
