import Link from 'next/link'
import type { CreativeRequest, CreativeRequestType } from '@/types/database'

interface Props {
  request: CreativeRequest & {
    client: { id: string; name: string } | null
    assignee: { id: string; full_name: string | null } | null
  }
}

const TYPE_LABELS: Record<CreativeRequestType, string> = {
  image: 'Imagem',
  video: 'Vídeo',
  site: 'Site',
}

const TYPE_COLORS: Record<CreativeRequestType, string> = {
  image: 'bg-purple-100 text-purple-700',
  video: 'bg-blue-100 text-blue-700',
  site: 'bg-orange-100 text-orange-700',
}

export function RequestCard({ request }: Props) {
  return (
    <Link
      href={`/criativos/${request.id}`}
      className="block bg-white border rounded-lg p-3 hover:shadow-sm hover:border-indigo-300 transition-all"
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <p className="text-sm font-medium text-gray-900 leading-snug line-clamp-2">
          {request.title}
        </p>
        <span className={`text-xs px-1.5 py-0.5 rounded shrink-0 font-medium ${TYPE_COLORS[request.request_type]}`}>
          {TYPE_LABELS[request.request_type]}
        </span>
      </div>
      <div className="space-y-0.5">
        {request.client && (
          <p className="text-xs text-gray-500">{request.client.name}</p>
        )}
        {request.assignee?.full_name && (
          <p className="text-xs text-gray-400">{request.assignee.full_name}</p>
        )}
        {request.revision_count > 0 && (
          <p className="text-xs text-amber-600 font-medium">
            {request.revision_count} revisão{request.revision_count > 1 ? 'ões' : ''}
          </p>
        )}
      </div>
    </Link>
  )
}
