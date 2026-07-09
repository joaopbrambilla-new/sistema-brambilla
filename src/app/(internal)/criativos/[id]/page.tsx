import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { RequestStatusControl } from '@/components/criativos/RequestStatusControl'
import { RequestAssignControl } from '@/components/criativos/RequestAssignControl'
import { RequestCommentForm } from '@/components/criativos/RequestCommentForm'
import { AttachmentSection } from '@/components/criativos/AttachmentSection'
import type {
  AppMetadata,
  UserRole,
  CreativeRequestStatus,
  CreativeRequestType,
  CreativeRequestAttachment,
} from '@/types/database'

const MANAGER_ROLES: UserRole[] = ['admin_master', 'gestor']

const STATUS_LABELS: Record<CreativeRequestStatus, string> = {
  draft: 'Rascunho',
  requested: 'Solicitado',
  in_progress: 'Em produção',
  review: 'Em revisão',
  done: 'Concluído',
  cancelled: 'Cancelado',
}

const STATUS_COLORS: Record<CreativeRequestStatus, string> = {
  draft: 'bg-gray-100 text-gray-600',
  requested: 'bg-indigo-100 text-indigo-700',
  in_progress: 'bg-blue-100 text-blue-700',
  review: 'bg-amber-100 text-amber-700',
  done: 'bg-green-100 text-green-700',
  cancelled: 'bg-red-100 text-red-600',
}

const TYPE_LABELS: Record<CreativeRequestType, string> = {
  image: 'Imagem',
  video: 'Vídeo',
  site: 'Site',
}

interface Props {
  params: { id: string }
}

export default async function CriativoDetailPage({ params }: Props) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') redirect('/pipeline')
  const role = metadata.role as UserRole
  const organizationId = metadata.organization_id
  const canManage = MANAGER_ROLES.includes(role)

  const [{ data: request }, { data: comments }, { data: members }] = await Promise.all([
    supabase
      .from('creative_requests')
      .select('*, client:clients(id, name), requester:profiles!requested_by(id, full_name), assignee:profiles!assigned_to(id, full_name)')
      .eq('id', params.id)
      .eq('organization_id', organizationId)
      .is('deleted_at', null)
      .single(),
    supabase
      .from('creative_request_comments')
      .select('*, author:profiles!author_id(id, full_name)')
      .eq('creative_request_id', params.id)
      .order('created_at', { ascending: true }),
    supabase
      .from('profiles')
      .select('id, full_name')
      .eq('user_type', 'internal')
      .eq('organization_id', organizationId)
      .order('full_name', { ascending: true }),
  ])

  if (!request) notFound()

  // Build signed URLs for attachments (1h expiry)
  const rawAttachments = (request.attachments as CreativeRequestAttachment[]) ?? []
  const attachmentsWithUrls = await Promise.all(
    rawAttachments.map(async (att) => {
      const { data } = await supabase.storage
        .from('criativos')
        .createSignedUrl(att.storage_path, 3600)
      return { ...att, signedUrl: data?.signedUrl ?? null }
    })
  )

  return (
    <div className="p-6 max-w-4xl">
      {/* Breadcrumb */}
      <a href="/criativos" className="text-sm text-gray-500 hover:text-gray-700">← Criativos</a>

      <div className="mt-4 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Title and meta */}
          <div>
            <div className="flex items-start gap-3 mb-2">
              <h1 className="text-xl font-semibold flex-1">{request.title}</h1>
              <span className={`text-xs px-2 py-1 rounded-full font-medium shrink-0 ${STATUS_COLORS[request.status as CreativeRequestStatus]}`}>
                {STATUS_LABELS[request.status as CreativeRequestStatus]}
              </span>
            </div>
            <div className="flex flex-wrap gap-2 text-xs text-gray-500">
              <span>{TYPE_LABELS[request.request_type as CreativeRequestType]}</span>
              {request.client && <span>· {(request.client as { name: string }).name}</span>}
              {request.revision_count > 0 && (
                <span className="text-amber-600 font-medium">
                  · {request.revision_count} revis{request.revision_count > 1 ? 'ões' : 'ão'}
                </span>
              )}
            </div>
          </div>

          {/* Brief */}
          {request.brief && (
            <div>
              <h2 className="text-sm font-medium text-gray-700 mb-1">Brief</h2>
              <p className="text-sm text-gray-600 whitespace-pre-wrap">{request.brief}</p>
            </div>
          )}

          {/* Attachments */}
          <div>
            <h2 className="text-sm font-medium text-gray-700 mb-2">Arquivos</h2>
            <AttachmentSection requestId={request.id} attachments={attachmentsWithUrls} />
          </div>

          {/* Comments */}
          <div>
            <h2 className="text-sm font-medium text-gray-700 mb-3">
              Comentários ({(comments ?? []).length})
            </h2>
            <div className="space-y-3 mb-4">
              {(comments ?? []).map(comment => (
                <div key={comment.id} className="border rounded-lg px-4 py-3 bg-white">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-medium text-gray-700">
                      {(comment.author as { full_name: string | null } | null)?.full_name ?? 'Usuário'}
                    </span>
                    <span className="text-xs text-gray-400">
                      {new Date(comment.created_at).toLocaleDateString('pt-BR', {
                        day: '2-digit', month: '2-digit', year: 'numeric',
                        hour: '2-digit', minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="text-sm text-gray-700 whitespace-pre-wrap">{comment.body}</p>
                </div>
              ))}
              {(comments ?? []).length === 0 && (
                <p className="text-sm text-gray-400">Nenhum comentário ainda.</p>
              )}
            </div>
            <RequestCommentForm requestId={request.id} />
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-5">
          {/* Status control */}
          <div className="border rounded-lg p-4 bg-white">
            <h2 className="text-sm font-medium text-gray-700 mb-3">Ações</h2>
            <RequestStatusControl
              requestId={request.id}
              currentStatus={request.status as CreativeRequestStatus}
              canDelete={canManage}
            />
          </div>

          {/* Assignment */}
          {canManage && (
            <div className="border rounded-lg p-4 bg-white">
              <h2 className="text-sm font-medium text-gray-700 mb-2">Responsável</h2>
              <RequestAssignControl
                requestId={request.id}
                currentAssigneeId={request.assigned_to}
                members={members ?? []}
              />
            </div>
          )}

          {/* Meta info */}
          <div className="border rounded-lg p-4 bg-white text-sm space-y-2">
            <div>
              <span className="text-gray-500 text-xs">Solicitado por</span>
              <p className="text-gray-800">
                {(request.requester as { full_name: string | null } | null)?.full_name ?? '—'}
              </p>
            </div>
            <div>
              <span className="text-gray-500 text-xs">Criado em</span>
              <p className="text-gray-800">
                {new Date(request.created_at).toLocaleDateString('pt-BR')}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
