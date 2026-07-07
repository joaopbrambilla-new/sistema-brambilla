'use client'

import { useState, useTransition } from 'react'
import { createActivity } from '@/app/(internal)/crm/detail-actions'
import type { LeadActivity, PipelineStage } from '@/types/database'

interface Props {
  leadId: string
  activities: (LeadActivity & { from_stage?: PipelineStage | null; to_stage?: PipelineStage | null })[]
}

export function LeadActivitiesPanel({ leadId, activities }: Props) {
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleSubmit(formData: FormData) {
    setError(null)
    startTransition(async () => {
      try {
        await createActivity(leadId, formData)
      } catch (e) {
        setError((e as Error).message)
      }
    })
  }

  const typeLabel: Record<string, string> = {
    stage_change: 'Mudança de estágio',
    note: 'Nota',
    call: 'Ligação',
    whatsapp: 'WhatsApp',
  }

  return (
    <div>
      <h2 className="text-base font-semibold mb-3">Atividades</h2>
      <div className="space-y-2 mb-4">
        {activities.map(a => (
          <div key={a.id} className="text-sm border-l-2 border-indigo-200 pl-3 py-1">
            <p className="text-xs text-gray-400">{new Date(a.created_at).toLocaleString('pt-BR')}</p>
            <p className="font-medium text-gray-700">{typeLabel[a.activity_type]}</p>
            {a.activity_type === 'stage_change' && (
              <p className="text-gray-600">
                {a.from_stage?.name ?? '?'} → {a.to_stage?.name ?? '?'}
              </p>
            )}
            {a.body && <p className="text-gray-600">{a.body}</p>}
          </div>
        ))}
        {activities.length === 0 && <p className="text-sm text-gray-500">Nenhuma atividade ainda.</p>}
      </div>

      <form action={handleSubmit} className="space-y-2">
        <select name="activity_type" className="w-full border rounded-md px-3 py-2 text-sm">
          <option value="note">Nota</option>
          <option value="call">Ligação</option>
        </select>
        <textarea
          name="body"
          rows={2}
          placeholder="Descrição..."
          className="w-full border rounded-md px-3 py-2 text-sm"
        />
        {error && <p className="text-xs text-red-600">{error}</p>}
        <button type="submit" disabled={isPending}
          className="w-full bg-indigo-600 text-white py-2 rounded-md text-sm hover:bg-indigo-700 disabled:opacity-50">
          {isPending ? 'Salvando...' : 'Registrar atividade'}
        </button>
      </form>
    </div>
  )
}
