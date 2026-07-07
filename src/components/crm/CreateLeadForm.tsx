'use client'

import { useState, useTransition } from 'react'
import { createLead } from '@/app/(internal)/crm/lead-actions'
import type { PipelineStage } from '@/types/database'

interface Props {
  pipelineId: string
  stages: PipelineStage[]
  defaultStageId: string
  onClose: () => void
}

export function CreateLeadForm({ pipelineId, stages, defaultStageId, onClose }: Props) {
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleSubmit(formData: FormData) {
    setError(null)
    startTransition(async () => {
      try {
        await createLead(pipelineId, formData)
        onClose()
      } catch (e) {
        setError((e as Error).message)
      }
    })
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl p-6 w-full max-w-md shadow-xl">
        <h2 className="text-lg font-semibold mb-4">Novo Lead</h2>
        {error && <p className="text-sm text-red-600 mb-3">{error}</p>}
        <form action={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nome *</label>
            <input name="name" required className="w-full border rounded-md px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input name="email" type="email" className="w-full border rounded-md px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Telefone</label>
            <input name="phone" className="w-full border rounded-md px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Estágio</label>
            <select name="stage_id" defaultValue={defaultStageId} className="w-full border rounded-md px-3 py-2 text-sm">
              {stages.map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Origem</label>
            <select name="source" defaultValue="manual" className="w-full border rounded-md px-3 py-2 text-sm">
              <option value="manual">Manual</option>
              <option value="meta_lead_ads">Meta Lead Ads</option>
              <option value="google_ads">Google Ads</option>
            </select>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose}
              className="flex-1 border rounded-md py-2 text-sm text-gray-700 hover:bg-gray-50">
              Cancelar
            </button>
            <button type="submit" disabled={isPending}
              className="flex-1 bg-indigo-600 text-white rounded-md py-2 text-sm hover:bg-indigo-700 disabled:opacity-50">
              {isPending ? 'Criando...' : 'Criar lead'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
