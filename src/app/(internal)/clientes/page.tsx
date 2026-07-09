import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import type { AppMetadata, UserRole } from '@/types/database'
import ClientTable from '@/components/clientes/ClientTable'

interface Props {
  searchParams: { archived?: string }
}

export default async function ClientesPage({ searchParams }: Props) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') redirect('/pipeline')

  const isArchivedView = searchParams.archived === '1'
  const userRole = metadata.role as UserRole | undefined

  // Archived clients bypass RLS (deleted_at IS NOT NULL is excluded by SELECT policy)
  const clientQuery = isArchivedView
    ? createAdminClient()
        .from('clients')
        .select(`
          id, name, status,
          situacao_operacional, risco_nivel, risco_motivo,
          forma_pagamento, platforms, verba_google, verba_meta,
          link_conta_google, link_conta_meta, link_site,
          gestor_id, deleted_at,
          gestor:profiles!gestor_id(id, full_name)
        `)
        .eq('organization_id', metadata.organization_id)
        .not('deleted_at', 'is', null)
        .order('deleted_at', { ascending: false })
    : supabase
        .from('clients')
        .select(`
          id, name, status,
          situacao_operacional, risco_nivel, risco_motivo,
          forma_pagamento, platforms, verba_google, verba_meta,
          link_conta_google, link_conta_meta, link_site,
          gestor_id,
          gestor:profiles!gestor_id(id, full_name)
        `)
        .order('name')

  const [{ data: clients }, { data: profiles }] = await Promise.all([
    clientQuery,
    supabase
      .from('profiles')
      .select('id, full_name')
      .eq('user_type', 'internal')
      .order('full_name'),
  ])

  type RawGestor = { id: string; full_name: string | null }
  const normalizedClients = (clients ?? []).map(c => {
    const rawGestor = (c as { gestor: unknown }).gestor as RawGestor[] | RawGestor | null
    const gestor = Array.isArray(rawGestor) ? (rawGestor[0] ?? null) : rawGestor
    return { ...c, gestor }
  })

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold">Clientes</h1>
          <div className="flex rounded-md border overflow-hidden text-sm">
            <Link
              href="/clientes"
              className={`px-3 py-1.5 ${!isArchivedView ? 'bg-indigo-600 text-white font-medium' : 'text-gray-600 hover:bg-gray-50'}`}
            >
              Ativos
            </Link>
            <Link
              href="/clientes?archived=1"
              className={`px-3 py-1.5 border-l ${isArchivedView ? 'bg-amber-500 text-white font-medium' : 'text-gray-600 hover:bg-gray-50'}`}
            >
              Arquivados
            </Link>
          </div>
        </div>
        {!isArchivedView && (
          <Link
            href="/clientes/novo"
            className="bg-indigo-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-indigo-700"
          >
            Novo Cliente
          </Link>
        )}
      </div>
      <ClientTable
        clients={normalizedClients as Parameters<typeof ClientTable>[0]['clients']}
        profiles={profiles ?? []}
        userRole={userRole}
        isArchivedView={isArchivedView}
      />
    </div>
  )
}
