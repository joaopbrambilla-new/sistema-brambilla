import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { RequestCard } from '@/components/criativos/RequestCard'
import type { AppMetadata, CreativeRequest, CreativeRequestStatus, CreativeRequestType } from '@/types/database'

type RequestWithJoins = CreativeRequest & {
  client: { id: string; name: string } | null
  assignee: { id: string; full_name: string | null } | null
}

const COLUMNS: { status: CreativeRequestStatus; label: string; color: string }[] = [
  { status: 'requested', label: 'Solicitado', color: 'text-indigo-700' },
  { status: 'in_progress', label: 'Em produção', color: 'text-blue-700' },
  { status: 'review', label: 'Em revisão', color: 'text-amber-700' },
  { status: 'done', label: 'Concluído', color: 'text-green-700' },
]

const TYPE_LABELS: Record<CreativeRequestType, string> = {
  image: 'Imagem',
  video: 'Vídeo',
  site: 'Site',
}

interface Props {
  searchParams: { type?: string }
}

export default async function CriativosPage({ searchParams }: Props) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') redirect('/pipeline')
  const organizationId = metadata.organization_id

  const VALID_TYPES: CreativeRequestType[] = ['image', 'video', 'site']
  const rawType = searchParams.type
  const typeFilter = rawType && (VALID_TYPES as string[]).includes(rawType)
    ? rawType as CreativeRequestType
    : undefined

  let query = supabase
    .from('creative_requests')
    .select('*, client:clients(id, name), assignee:profiles!assigned_to(id, full_name)')
    .is('deleted_at', null)
    .in('status', ['requested', 'in_progress', 'review', 'done'])
    .order('created_at', { ascending: false })

  if (organizationId) query = query.eq('organization_id', organizationId)
  if (typeFilter) query = query.eq('request_type', typeFilter)

  const [{ data: requests }, { data: drafts }] = await Promise.all([
    query,
    supabase
      .from('creative_requests')
      .select('*, client:clients(id, name), assignee:profiles!assigned_to(id, full_name)')
      .is('deleted_at', null)
      .eq('status', 'draft')
      .eq('organization_id', organizationId ?? '')
      .order('created_at', { ascending: false }),
  ])

  const grouped = Object.fromEntries(
    COLUMNS.map(col => [
      col.status,
      (requests ?? []).filter(r => r.status === col.status) as RequestWithJoins[],
    ])
  ) as Record<CreativeRequestStatus, RequestWithJoins[]>

  return (
    <div className="p-6 flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 shrink-0">
        <h1 className="text-xl font-semibold">Criativos</h1>
        <div className="flex items-center gap-3">
          {/* Type filter */}
          <div className="flex gap-1">
            <a
              href="/criativos"
              className={`text-xs px-2 py-1 rounded border ${!typeFilter ? 'bg-gray-900 text-white border-gray-900' : 'text-gray-600 border-gray-200 hover:border-gray-400'}`}
            >
              Todos
            </a>
            {VALID_TYPES.map(t => (
              <a
                key={t}
                href={`/criativos?type=${t}`}
                className={`text-xs px-2 py-1 rounded border ${typeFilter === t ? 'bg-gray-900 text-white border-gray-900' : 'text-gray-600 border-gray-200 hover:border-gray-400'}`}
              >
                {TYPE_LABELS[t]}
              </a>
            ))}
          </div>
          <Link
            href="/criativos/novo"
            className="px-3 py-1.5 bg-indigo-600 text-white text-sm rounded-md hover:bg-indigo-700"
          >
            + Nova solicitação
          </Link>
        </div>
      </div>

      {/* Kanban board */}
      <div className="flex gap-4 overflow-x-auto pb-4 flex-1">
        {COLUMNS.map(col => (
          <div key={col.status} className="flex-shrink-0 w-72">
            <div className="flex items-center justify-between mb-2 px-1">
              <span className={`text-sm font-medium ${col.color}`}>{col.label}</span>
              <span className="text-xs text-gray-400">{grouped[col.status].length}</span>
            </div>
            <div className="space-y-2">
              {grouped[col.status].map(req => (
                <RequestCard key={req.id} request={req} />
              ))}
              {grouped[col.status].length === 0 && (
                <p className="text-xs text-gray-400 px-1 py-2">Nenhum criativo</p>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Drafts section */}
      {(drafts ?? []).length > 0 && (
        <div className="mt-6 shrink-0">
          <p className="text-xs font-medium text-gray-500 mb-2">
            Rascunhos ({drafts!.length})
          </p>
          <div className="flex gap-2 flex-wrap">
            {(drafts ?? []).map(req => (
              <Link
                key={req.id}
                href={`/criativos/${req.id}`}
                className="text-xs px-2 py-1 border rounded-md text-gray-500 hover:border-gray-400 hover:text-gray-700"
              >
                {req.title}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
