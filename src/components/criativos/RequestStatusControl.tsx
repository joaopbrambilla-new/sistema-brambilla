'use client'

import { useState, useTransition } from 'react'
import { updateRequestStatus, softDeleteRequest } from '@/app/(internal)/criativos/request-actions'
import type { CreativeRequestStatus } from '@/types/database'

interface Props {
  requestId: string
  currentStatus: CreativeRequestStatus
  canDelete: boolean
}

const STATUS_LABELS: Record<CreativeRequestStatus, string> = {
  draft: 'Rascunho',
  requested: 'Solicitado',
  in_progress: 'Em produção',
  review: 'Em revisão',
  done: 'Concluído',
  cancelled: 'Cancelado',
}

const TRANSITIONS: Partial<Record<CreativeRequestStatus, CreativeRequestStatus[]>> = {
  draft: ['requested', 'cancelled'],
  requested: ['in_progress', 'cancelled'],
  in_progress: ['review', 'cancelled'],
  review: ['in_progress', 'done', 'cancelled'],
}

export function RequestStatusControl({ requestId, currentStatus, canDelete }: Props) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function handleStatus(status: CreativeRequestStatus) {
    setError(null)
    startTransition(async () => {
      try {
        await updateRequestStatus(requestId, status)
      } catch (err) {
        setError((err as Error).message)
      }
    })
  }

  function handleDelete() {
    if (!confirm('Excluir esta solicitação? Esta ação não pode ser desfeita.')) return
    setError(null)
    startTransition(async () => {
      try {
        await softDeleteRequest(requestId)
        window.location.href = '/criativos'
      } catch (err) {
        setError((err as Error).message)
      }
    })
  }

  const nextStatuses = TRANSITIONS[currentStatus] ?? []

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {nextStatuses.map(status => (
          <button
            key={status}
            onClick={() => handleStatus(status)}
            disabled={isPending}
            className={`text-sm px-3 py-1.5 rounded-md border font-medium disabled:opacity-50 ${
              status === 'cancelled'
                ? 'border-red-200 text-red-600 hover:bg-red-50'
                : 'border-indigo-200 text-indigo-700 hover:bg-indigo-50'
            }`}
          >
            → {STATUS_LABELS[status]}
          </button>
        ))}
        {canDelete && (
          <button
            onClick={handleDelete}
            disabled={isPending}
            className="text-sm px-3 py-1.5 rounded-md border border-red-200 text-red-500 hover:bg-red-50 disabled:opacity-50"
          >
            Excluir
          </button>
        )}
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  )
}
