'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { moveLead, softDeleteLead } from '@/app/(internal)/crm/lead-actions'
import type { Lead, PipelineStage } from '@/types/database'

interface Props {
  lead: Lead
  stages: PipelineStage[]
}

export function LeadCard({ lead, stages }: Props) {
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleMove(newStageId: string) {
    if (newStageId === lead.stage_id) return
    setError(null)
    startTransition(async () => {
      try {
        await moveLead(lead.id, newStageId)
      } catch (e) {
        setError((e as Error).message)
      }
    })
  }

  function handleDelete() {
    if (!confirm(`Arquivar "${lead.name}"?`)) return
    setError(null)
    startTransition(async () => {
      try {
        await softDeleteLead(lead.id)
      } catch (e) {
        setError((e as Error).message)
      }
    })
  }

  const statusColors: Record<string, string> = {
    none: '',
    pending_review: 'border-l-4 border-l-yellow-400',
    converted: 'border-l-4 border-l-green-500',
  }

  return (
    <div className={`bg-white rounded-lg p-3 shadow-sm border ${statusColors[lead.conversion_status]} ${isPending ? 'opacity-60' : ''}`}>
      <Link href={`/crm/leads/${lead.id}`} className="block font-medium text-sm hover:text-indigo-600 mb-1">
        {lead.name}
      </Link>
      {lead.email && <p className="text-xs text-gray-500 mb-1">{lead.email}</p>}
      {lead.phone && <p className="text-xs text-gray-500 mb-2">{lead.phone}</p>}
      {error && <p className="text-xs text-red-600 mb-1">{error}</p>}
      <div className="flex items-center gap-2">
        <select
          value={lead.stage_id}
          onChange={e => handleMove(e.target.value)}
          disabled={isPending}
          className="text-xs border rounded px-1 py-0.5 flex-1"
        >
          {stages.map(s => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <button onClick={handleDelete} disabled={isPending}
          className="text-xs text-red-400 hover:text-red-600">
          ✕
        </button>
      </div>
    </div>
  )
}
