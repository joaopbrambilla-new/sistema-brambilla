'use client'

import { useState, useTransition } from 'react'
import { updateTaskStatus, softDeleteTask, assignTask } from '@/app/(internal)/tarefas/task-actions'
import type { Task, TaskStatus } from '@/types/database'

interface Props {
  task: Task & {
    client?: { id: string; name: string } | null
    assignee?: { id: string; full_name: string | null } | null
  }
  canDelete: boolean
  members: { id: string; full_name: string | null }[]
}

const STATUS_LABELS: Record<TaskStatus, string> = {
  pending: 'Pendente',
  in_progress: 'Em andamento',
  done: 'Concluída',
  cancelled: 'Cancelada',
}

const STATUS_COLORS: Record<TaskStatus, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  in_progress: 'bg-blue-100 text-blue-800',
  done: 'bg-green-100 text-green-800',
  cancelled: 'bg-gray-100 text-gray-500',
}

const NEXT_STATUS: Record<TaskStatus, TaskStatus> = {
  pending: 'in_progress',
  in_progress: 'done',
  done: 'pending',
  cancelled: 'pending',
}

export function TaskRow({ task, canDelete, members }: Props) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function handleStatusToggle() {
    setError(null)
    startTransition(async () => {
      try {
        await updateTaskStatus(task.id, NEXT_STATUS[task.status])
      } catch (err) {
        setError((err as Error).message)
      }
    })
  }

  function handleDelete() {
    setError(null)
    startTransition(async () => {
      try {
        await softDeleteTask(task.id)
      } catch (err) {
        setError((err as Error).message)
      }
    })
  }

  function handleAssign(e: React.ChangeEvent<HTMLSelectElement>) {
    const value = e.target.value || null
    setError(null)
    startTransition(async () => {
      try {
        await assignTask(task.id, value)
      } catch (err) {
        setError((err as Error).message)
      }
    })
  }

  const todayStr = new Date().toLocaleDateString('sv') // 'sv' locale → 'YYYY-MM-DD'
  const isOverdue =
    task.due_date &&
    task.status !== 'done' &&
    task.status !== 'cancelled' &&
    task.due_date < todayStr

  return (
    <div className={`flex items-center justify-between border rounded-lg px-4 py-3 bg-white ${isPending ? 'opacity-60' : ''}`}>
      <div className="flex-1 min-w-0 mr-4">
        <p className="text-sm font-medium text-gray-900 truncate">{task.title}</p>
        <div className="flex items-center gap-2 mt-1 flex-wrap">
          {task.client && (
            <span className="text-xs text-gray-500">{task.client.name}</span>
          )}
          <select
            value={task.assigned_to ?? ''}
            onChange={handleAssign}
            disabled={isPending}
            className="text-xs text-gray-400 bg-transparent border-none cursor-pointer hover:text-gray-600 focus:outline-none focus:text-gray-800 disabled:opacity-50 max-w-[140px] truncate"
          >
            <option value="">· Sem responsável</option>
            {members.map(m => (
              <option key={m.id} value={m.id}>· {m.full_name ?? 'Usuário'}</option>
            ))}
          </select>
          {task.due_date && (
            <span className={`text-xs ${isOverdue ? 'text-red-600 font-medium' : 'text-gray-400'}`}>
              · {isOverdue ? 'Atrasada: ' : ''}{task.due_date}
            </span>
          )}
        </div>
        {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={handleStatusToggle}
          disabled={isPending}
          className={`text-xs px-2 py-1 rounded-full font-medium ${STATUS_COLORS[task.status]} hover:opacity-80 disabled:opacity-50`}
          title="Clique para avançar o status"
        >
          {STATUS_LABELS[task.status]}
        </button>
        {canDelete && (
          <button
            onClick={handleDelete}
            disabled={isPending}
            className="text-xs text-red-400 hover:text-red-600 disabled:opacity-50"
          >
            ×
          </button>
        )}
      </div>
    </div>
  )
}
