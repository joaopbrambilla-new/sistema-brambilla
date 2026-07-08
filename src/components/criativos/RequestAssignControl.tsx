'use client'

import { useState, useTransition } from 'react'
import { assignRequest } from '@/app/(internal)/criativos/request-actions'

interface Props {
  requestId: string
  currentAssigneeId: string | null
  members: { id: string; full_name: string | null }[]
}

export function RequestAssignControl({ requestId, currentAssigneeId, members }: Props) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function handleChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const value = e.target.value || null
    setError(null)
    startTransition(async () => {
      try {
        await assignRequest(requestId, value)
      } catch (err) {
        setError((err as Error).message)
      }
    })
  }

  return (
    <div>
      <select
        value={currentAssigneeId ?? ''}
        onChange={handleChange}
        disabled={isPending}
        className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
      >
        <option value="">Sem responsável</option>
        {members.map(m => (
          <option key={m.id} value={m.id}>{m.full_name ?? m.id}</option>
        ))}
      </select>
      {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
    </div>
  )
}
