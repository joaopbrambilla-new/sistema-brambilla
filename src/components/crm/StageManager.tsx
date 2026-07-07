'use client'

import { useState, useTransition } from 'react'
import { createStage, updateStage, deleteStage, reorderStages } from '@/app/(internal)/crm/pipeline-actions'
import type { PipelineStage } from '@/types/database'

interface Props {
  pipelineId: string
  initialStages: PipelineStage[]
}

export function StageManager({ pipelineId, initialStages }: Props) {
  const [stages, setStages] = useState(initialStages)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleCreate(formData: FormData) {
    setError(null)
    startTransition(async () => {
      try {
        await createStage(pipelineId, formData)
      } catch (e) {
        setError((e as Error).message)
      }
    })
  }

  function handleUpdate(stageId: string, formData: FormData) {
    setError(null)
    startTransition(async () => {
      try {
        await updateStage(stageId, pipelineId, formData)
        setEditingId(null)
      } catch (e) {
        setError((e as Error).message)
      }
    })
  }

  function handleDelete(stageId: string) {
    if (!confirm('Excluir estágio?')) return
    setError(null)
    startTransition(async () => {
      try {
        await deleteStage(stageId, pipelineId)
        setStages(prev => prev.filter(s => s.id !== stageId))
      } catch (e) {
        setError((e as Error).message)
      }
    })
  }

  function moveUp(index: number) {
    if (index === 0) return
    const newOrder = [...stages]
    ;[newOrder[index - 1], newOrder[index]] = [newOrder[index], newOrder[index - 1]]
    setStages(newOrder)
    startTransition(async () => {
      try {
        await reorderStages(pipelineId, newOrder.map(s => s.id))
      } catch (e) {
        setError((e as Error).message)
      }
    })
  }

  function moveDown(index: number) {
    if (index === stages.length - 1) return
    const newOrder = [...stages]
    ;[newOrder[index], newOrder[index + 1]] = [newOrder[index + 1], newOrder[index]]
    setStages(newOrder)
    startTransition(async () => {
      try {
        await reorderStages(pipelineId, newOrder.map(s => s.id))
      } catch (e) {
        setError((e as Error).message)
      }
    })
  }

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="space-y-2">
        {stages.map((stage, index) => (
          <div key={stage.id} className="flex items-center gap-3 p-3 border rounded-lg bg-white">
            <div className="w-4 h-4 rounded-full shrink-0" style={{ backgroundColor: stage.color }} />
            {editingId === stage.id ? (
              <form
                action={(fd) => handleUpdate(stage.id, fd)}
                className="flex gap-2 flex-1"
              >
                <input
                  name="name"
                  defaultValue={stage.name}
                  required
                  className="border rounded px-2 py-1 text-sm flex-1"
                />
                <input
                  name="color"
                  type="color"
                  defaultValue={stage.color}
                  className="w-8 h-8 border rounded cursor-pointer"
                />
                <button type="submit" className="text-sm text-indigo-600" disabled={isPending}>
                  Salvar
                </button>
                <button type="button" onClick={() => setEditingId(null)} className="text-sm text-gray-500">
                  Cancelar
                </button>
              </form>
            ) : (
              <>
                <span className="text-sm flex-1">{stage.name}</span>
                <div className="flex gap-1">
                  <button onClick={() => moveUp(index)} disabled={index === 0 || isPending}
                    className="text-xs text-gray-400 hover:text-gray-700 px-1">↑</button>
                  <button onClick={() => moveDown(index)} disabled={index === stages.length - 1 || isPending}
                    className="text-xs text-gray-400 hover:text-gray-700 px-1">↓</button>
                  <button onClick={() => setEditingId(stage.id)} className="text-xs text-indigo-500 hover:text-indigo-700 px-1">
                    Editar
                  </button>
                  <button onClick={() => handleDelete(stage.id)} className="text-xs text-red-500 hover:text-red-700 px-1">
                    Excluir
                  </button>
                </div>
              </>
            )}
          </div>
        ))}
        {stages.length === 0 && (
          <p className="text-sm text-gray-500">Nenhum estágio ainda.</p>
        )}
      </div>

      <form action={handleCreate} className="flex gap-2">
        <input
          name="name"
          required
          placeholder="Nome do estágio"
          className="border rounded-md px-3 py-2 text-sm flex-1"
        />
        <input
          name="color"
          type="color"
          defaultValue="#6366f1"
          className="w-10 h-10 border rounded cursor-pointer"
        />
        <button
          type="submit"
          disabled={isPending}
          className="bg-indigo-600 text-white px-4 py-2 rounded-md text-sm hover:bg-indigo-700 disabled:opacity-50"
        >
          Adicionar
        </button>
      </form>
    </div>
  )
}
