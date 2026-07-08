'use client'

import { useState, useTransition } from 'react'
import { deleteTemplate } from '@/app/(internal)/tarefas/template-actions'
import type { TaskTemplate, TaskTriggerType, TaskRecurrenceInterval } from '@/types/database'

interface Props {
  template: TaskTemplate
}

const TRIGGER_LABELS: Record<TaskTriggerType, string> = {
  client_created: 'Onboarding',
  manual: 'Manual',
  recurring: 'Recorrente',
}

const RECURRENCE_LABELS: Record<TaskRecurrenceInterval, string> = {
  daily: 'Diário',
  weekly: 'Semanal',
  monthly: 'Mensal',
}

export function TaskTemplateRow({ template }: Props) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function handleDelete() {
    setError(null)
    startTransition(async () => {
      try {
        await deleteTemplate(template.id)
      } catch (err) {
        setError((err as Error).message)
      }
    })
  }

  return (
    <div className="flex items-center justify-between border rounded-lg px-4 py-3 bg-white">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-900 truncate">{template.title}</p>
        <p className="text-xs text-gray-500 mt-0.5">
          {TRIGGER_LABELS[template.trigger_type]}
          {template.recurrence_interval && ` · ${RECURRENCE_LABELS[template.recurrence_interval]}`}
          {template.due_offset_days > 0 && ` · prazo em ${template.due_offset_days}d`}
        </p>
        {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
      </div>
      <button
        onClick={handleDelete}
        disabled={isPending}
        className="ml-4 text-xs text-red-500 hover:text-red-700 disabled:opacity-50 shrink-0"
      >
        {isPending ? 'Excluindo…' : 'Excluir'}
      </button>
    </div>
  )
}
