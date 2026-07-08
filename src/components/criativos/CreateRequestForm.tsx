'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { createCreativeRequest } from '@/app/(internal)/criativos/request-actions'
import { generateBrief } from '@/app/(internal)/criativos/ai-actions'
import type { CreativeRequestType } from '@/types/database'

interface Props {
  clients: { id: string; name: string }[]
  members: { id: string; full_name: string | null }[]
}

const TYPE_LABELS: Record<CreativeRequestType, string> = {
  image: 'Imagem',
  video: 'Vídeo',
  site: 'Site',
}

export function CreateRequestForm({ clients, members }: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const [selectedClientId, setSelectedClientId] = useState('')
  const [selectedType, setSelectedType] = useState<CreativeRequestType | ''>('')
  const [briefValue, setBriefValue] = useState('')
  const [aiGenerated, setAiGenerated] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)
  const [aiPending, setAiPending] = useState(false)

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    setError(null)
    startTransition(async () => {
      try {
        const { id } = await createCreativeRequest(formData)
        router.push(`/criativos/${id}`)
      } catch (err) {
        setError((err as Error).message)
      }
    })
  }

  async function handleGenerateBrief() {
    const titleInput = (document.getElementById('brief-title') as HTMLInputElement)?.value?.trim()
    if (!selectedClientId || !selectedType || !titleInput) {
      setAiError('Preencha título, tipo e cliente antes de gerar o brief.')
      return
    }
    setAiError(null)
    setAiPending(true)
    try {
      const text = await generateBrief(selectedClientId, selectedType as CreativeRequestType, titleInput)
      setBriefValue(text)
      setAiGenerated(true)
    } catch (err) {
      setAiError((err as Error).message)
    } finally {
      setAiPending(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 max-w-xl">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Título *</label>
        <input
          id="brief-title"
          name="title"
          required
          className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          placeholder="Ex: Stories para campanha de Black Friday"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Tipo *</label>
        <select
          name="request_type"
          required
          value={selectedType}
          onChange={e => setSelectedType(e.target.value as CreativeRequestType | '')}
          className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">Selecione...</option>
          {(Object.keys(TYPE_LABELS) as CreativeRequestType[]).map(t => (
            <option key={t} value={t}>{TYPE_LABELS[t]}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Cliente *</label>
        <select
          name="client_id"
          required
          value={selectedClientId}
          onChange={e => setSelectedClientId(e.target.value)}
          className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">Selecione...</option>
          {clients.map(c => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Responsável</label>
        <select
          name="assigned_to"
          className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">Sem responsável</option>
          {members.map(m => (
            <option key={m.id} value={m.id}>{m.full_name ?? m.id}</option>
          ))}
        </select>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="block text-sm font-medium text-gray-700">Brief</label>
          <button
            type="button"
            onClick={handleGenerateBrief}
            disabled={aiPending || !selectedClientId || !selectedType}
            className="text-xs px-2 py-1 rounded border border-indigo-300 text-indigo-600 hover:bg-indigo-50 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {aiPending ? 'Gerando…' : '✦ Gerar com IA'}
          </button>
        </div>
        {aiError && <p className="text-xs text-red-600 mb-1">{aiError}</p>}
        {aiGenerated && (
          <p className="text-xs text-indigo-600 mb-1">Brief gerado com IA — edite à vontade.</p>
        )}
        <textarea
          name="brief"
          rows={6}
          value={briefValue}
          onChange={e => setBriefValue(e.target.value)}
          className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          placeholder="Descreva o que precisa ser criado, referências, formato, etc."
        />
        <input type="hidden" name="ai_generated" value={aiGenerated ? 'true' : 'false'} />
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex gap-2 pt-2">
        <button
          type="submit"
          disabled={isPending}
          className="px-4 py-2 bg-indigo-600 text-white text-sm rounded-md hover:bg-indigo-700 disabled:opacity-50"
        >
          {isPending ? 'Criando…' : 'Criar solicitação'}
        </button>
        <a
          href="/criativos"
          className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800"
        >
          Cancelar
        </a>
      </div>
    </form>
  )
}
