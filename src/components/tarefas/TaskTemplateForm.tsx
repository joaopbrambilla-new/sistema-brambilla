'use client'

import { useState, useTransition } from 'react'
import { createTemplate, updateTemplate } from '@/app/(internal)/tarefas/template-actions'
import type { TaskTemplate, TaskTriggerType, TaskRecurrenceInterval, UserRole } from '@/types/database'

interface Props {
  template?: TaskTemplate
  clients: { id: string; name: string }[]
  onDone?: () => void
}

const TRIGGER_LABELS: Record<TaskTriggerType, string> = {
  client_created: 'Onboarding (novo cliente)',
  manual: 'Manual',
  recurring: 'Recorrente',
}

const RECURRENCE_LABELS: Record<TaskRecurrenceInterval, string> = {
  daily: 'Diário',
  weekly: 'Semanal',
  monthly: 'Mensal',
}

const ROLE_LABELS: Record<UserRole, string> = {
  admin_master: 'Admin Master',
  gestor: 'Gestor',
  sdr: 'SDR',
  designer: 'Designer',
  editor: 'Editor',
}

export function TaskTemplateForm({ template, clients, onDone }: Props) {
  const [isPending, startTransition] = useTransition()
  const [triggerType, setTriggerType] = useState<TaskTriggerType>(
    template?.trigger_type ?? 'manual'
  )
  const [error, setError] = useState<string | null>(null)

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    setError(null)
    startTransition(async () => {
      try {
        if (template) {
          await updateTemplate(template.id, formData)
        } else {
          await createTemplate(formData)
        }
        onDone?.()
      } catch (err) {
        setError((err as Error).message)
      }
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Título *</label>
        <input
          name="title"
          defaultValue={template?.title ?? ''}
          required
          className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Descrição</label>
        <textarea
          name="description"
          defaultValue={template?.description ?? ''}
          rows={2}
          className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Tipo de gatilho *</label>
        <select
          name="trigger_type"
          value={triggerType}
          onChange={e => setTriggerType(e.target.value as TaskTriggerType)}
          className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          {(Object.keys(TRIGGER_LABELS) as TaskTriggerType[]).map(t => (
            <option key={t} value={t}>{TRIGGER_LABELS[t]}</option>
          ))}
        </select>
      </div>

      {triggerType === 'recurring' && (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Intervalo *</label>
          <select
            name="recurrence_interval"
            defaultValue={template?.recurrence_interval ?? 'weekly'}
            className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {(Object.keys(RECURRENCE_LABELS) as TaskRecurrenceInterval[]).map(r => (
              <option key={r} value={r}>{RECURRENCE_LABELS[r]}</option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Cliente (opcional)</label>
        <select
          name="client_id"
          defaultValue={template?.client_id ?? ''}
          className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">Todos os clientes</option>
          {clients.map(c => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Papel sugerido</label>
        <select
          name="assigned_role"
          defaultValue={template?.assigned_role ?? ''}
          className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">Sem sugestão</option>
          {(Object.keys(ROLE_LABELS) as UserRole[]).map(r => (
            <option key={r} value={r}>{ROLE_LABELS[r]}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Prazo (dias a partir do gatilho)
        </label>
        <input
          type="number"
          name="due_offset_days"
          min={0}
          defaultValue={template?.due_offset_days ?? 0}
          className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex gap-2 pt-2">
        <button
          type="submit"
          disabled={isPending}
          className="px-4 py-2 bg-indigo-600 text-white text-sm rounded-md hover:bg-indigo-700 disabled:opacity-50"
        >
          {isPending ? 'Salvando…' : template ? 'Salvar' : 'Criar modelo'}
        </button>
        {onDone && (
          <button
            type="button"
            onClick={onDone}
            className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800"
          >
            Cancelar
          </button>
        )}
      </div>
    </form>
  )
}
