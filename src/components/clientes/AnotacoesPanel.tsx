'use client'

import { useState, useTransition, useRef } from 'react'
import { addAnotacao } from '@/app/(internal)/clientes/[id]/anotacao-actions'
import type { ClienteAnotacao } from '@/types/database'

interface Props {
  clientId: string
  anotacoes: ClienteAnotacao[]
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })
}

const PREVIEW_COUNT = 3

function AnotacoesFeed({ anotacoes }: { anotacoes: ClienteAnotacao[] }) {
  const [expanded, setExpanded] = useState(false)

  if (anotacoes.length === 0) {
    return <p className="text-sm text-gray-400 text-center py-4">Nenhuma anotação ainda.</p>
  }

  const visible = expanded ? anotacoes : anotacoes.slice(0, PREVIEW_COUNT)
  const hasMore = anotacoes.length > PREVIEW_COUNT

  return (
    <div className="space-y-3">
      <ul className="space-y-3">
        {visible.map(a => (
          <li key={a.id} className="border-l-2 border-indigo-200 pl-3 py-1">
            <div className="flex items-baseline gap-2 mb-1">
              <span className="text-xs font-medium text-gray-700">
                {a.autor?.full_name ?? 'Usuário'}
              </span>
              <span className="text-xs text-gray-400">{formatDate(a.created_at)}</span>
            </div>
            <p className="text-sm text-gray-800 whitespace-pre-wrap">{a.texto}</p>
          </li>
        ))}
      </ul>
      {hasMore && (
        <button
          onClick={() => setExpanded(v => !v)}
          className="text-xs text-indigo-600 hover:text-indigo-800 font-medium"
        >
          {expanded
            ? 'Recolher'
            : `Ver mais anotações (${anotacoes.length - PREVIEW_COUNT} restantes)`}
        </button>
      )}
    </div>
  )
}

export default function AnotacoesPanel({ clientId, anotacoes }: Props) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const texto = textareaRef.current?.value ?? ''
    setError(null)
    startTransition(async () => {
      try {
        await addAnotacao(clientId, texto)
        if (textareaRef.current) textareaRef.current.value = ''
      } catch (err) {
        setError((err as Error).message)
      }
    })
  }

  return (
    <div className="border rounded-lg bg-white p-4 space-y-4">
      <h2 className="text-base font-semibold text-gray-800">Anotações</h2>

      {/* Formulário de nova anotação */}
      <form onSubmit={handleSubmit} className="space-y-2">
        <textarea
          ref={textareaRef}
          rows={3}
          placeholder="Escreva uma anotação… (ex: cliente pediu para pausar campanha do Google até dia 20)"
          disabled={isPending}
          className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none disabled:opacity-50"
        />
        {error && <p className="text-xs text-red-600">{error}</p>}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isPending}
            className="bg-indigo-600 text-white px-4 py-1.5 rounded-md text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
          >
            {isPending ? 'Salvando…' : 'Salvar anotação'}
          </button>
        </div>
      </form>

      {/* Feed cronológico (mais recente no topo) */}
      <AnotacoesFeed anotacoes={anotacoes} />
    </div>
  )
}
