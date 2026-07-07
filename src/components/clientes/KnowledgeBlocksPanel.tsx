'use client'

import { useState, useTransition } from 'react'
import {
  createKnowledgeBlock,
  updateKnowledgeBlock,
  deleteKnowledgeBlock,
} from '@/app/(internal)/clientes/[id]/knowledge-actions'
import type { KnowledgeBlock } from '@/types/database'

const BLOCK_TYPE_LABELS: Record<KnowledgeBlock['block_type'], string> = {
  historia: 'História',
  diferenciais: 'Diferenciais',
  publico: 'Público-alvo',
  tom_de_voz: 'Tom de Voz',
  outros: 'Outros',
}

const BLOCK_TYPES = Object.keys(BLOCK_TYPE_LABELS) as KnowledgeBlock['block_type'][]

interface Props {
  clientId: string
  blocks: KnowledgeBlock[]
}

export default function KnowledgeBlocksPanel({ clientId, blocks }: Props) {
  const [isPending, startTransition] = useTransition()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function handleAdd(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    const formData = new FormData(e.currentTarget)
    formData.set('position', String(blocks.length))
    startTransition(async () => {
      try {
        await createKnowledgeBlock(clientId, formData)
        setIsAdding(false)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao criar bloco')
      }
    })
  }

  function handleUpdate(blockId: string) {
    return (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault()
      setError(null)
      const formData = new FormData(e.currentTarget)
      startTransition(async () => {
        try {
          await updateKnowledgeBlock(blockId, clientId, formData)
          setEditingId(null)
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Erro ao atualizar bloco')
        }
      })
    }
  }

  function handleDelete(blockId: string) {
    if (!confirm('Excluir este bloco de conhecimento?')) return
    setError(null)
    startTransition(async () => {
      try {
        await deleteKnowledgeBlock(blockId, clientId)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao excluir bloco')
      }
    })
  }

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold">Base de Conhecimento</h2>
        <button
          onClick={() => { setIsAdding(true); setError(null) }}
          className="text-sm text-indigo-600 hover:text-indigo-800"
        >
          + Adicionar bloco
        </button>
      </div>

      {error && <p className="text-red-600 text-sm mb-3 bg-red-50 p-2 rounded">{error}</p>}

      {isAdding && (
        <form onSubmit={handleAdd} className="border rounded-md p-4 mb-4 space-y-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Tipo</label>
            <select
              name="block_type"
              required
              className="w-full border rounded px-3 py-2 text-sm"
            >
              {BLOCK_TYPES.map((t) => (
                <option key={t} value={t}>
                  {BLOCK_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Título (opcional)
            </label>
            <input
              name="title"
              className="w-full border rounded px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Conteúdo</label>
            <textarea
              name="content"
              rows={4}
              className="w-full border rounded px-3 py-2 text-sm"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={isPending}
              className="bg-indigo-600 text-white px-3 py-1.5 rounded text-sm disabled:opacity-50"
            >
              {isPending ? 'Salvando...' : 'Salvar'}
            </button>
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className="border px-3 py-1.5 rounded text-sm text-gray-700"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      <div className="space-y-3">
        {blocks.map((block) => (
          <div key={block.id} className="border rounded-md p-4">
            {editingId === block.id ? (
              <form onSubmit={handleUpdate(block.id)} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    Título (opcional)
                  </label>
                  <input
                    name="title"
                    defaultValue={block.title ?? ''}
                    className="w-full border rounded px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    Conteúdo
                  </label>
                  <textarea
                    name="content"
                    defaultValue={block.content ?? ''}
                    rows={4}
                    className="w-full border rounded px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={isPending}
                    className="bg-indigo-600 text-white px-3 py-1.5 rounded text-sm disabled:opacity-50"
                  >
                    {isPending ? 'Salvando...' : 'Salvar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="border px-3 py-1.5 rounded text-sm text-gray-700"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <span className="text-xs font-semibold text-indigo-600 uppercase tracking-wide">
                    {BLOCK_TYPE_LABELS[block.block_type]}
                  </span>
                  {block.title && (
                    <p className="font-medium mt-0.5">{block.title}</p>
                  )}
                  {block.content && (
                    <p className="text-sm text-gray-600 mt-1 whitespace-pre-wrap">
                      {block.content}
                    </p>
                  )}
                </div>
                <div className="flex gap-3 shrink-0">
                  <button
                    onClick={() => { setEditingId(block.id); setError(null) }}
                    className="text-xs text-gray-500 hover:text-gray-700"
                  >
                    Editar
                  </button>
                  <button
                    onClick={() => handleDelete(block.id)}
                    disabled={isPending}
                    className="text-xs text-red-500 hover:text-red-700 disabled:opacity-50"
                  >
                    Excluir
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
        {blocks.length === 0 && !isAdding && (
          <p className="text-sm text-gray-500 text-center py-6">
            Nenhum bloco de conhecimento cadastrado.
          </p>
        )}
      </div>
    </div>
  )
}
