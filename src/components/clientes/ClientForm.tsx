'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

interface InternalProfile {
  id: string
  full_name: string | null
  role: string | null
}

interface DefaultValues {
  name?: string
  status?: string
  media_budget?: number | null
  platforms?: string[] | null
  has_external_crm?: boolean
  gestor_id?: string | null
  social_media_id?: string | null
  supervisor_id?: string | null
}

interface Props {
  internalProfiles: InternalProfile[]
  defaultValues?: DefaultValues
  action: (formData: FormData) => Promise<{ id: string } | void>
  submitLabel: string
}

const PLATFORMS = ['meta', 'google', 'tiktok', 'linkedin']

export default function ClientForm({
  internalProfiles,
  defaultValues = {},
  action,
  submitLabel,
}: Props) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    const formData = new FormData(e.currentTarget)
    startTransition(async () => {
      try {
        const result = await action(formData)
        if (result && 'id' in result) {
          router.push(`/clientes/${result.id}`)
        } else {
          router.push('/clientes')
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro desconhecido')
      }
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 max-w-2xl">
      {error && (
        <p className="text-red-600 text-sm bg-red-50 border border-red-200 p-3 rounded">
          {error}
        </p>
      )}

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Nome <span className="text-red-500">*</span>
        </label>
        <input
          name="name"
          required
          defaultValue={defaultValues.name ?? ''}
          className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
        <select
          name="status"
          defaultValue={defaultValues.status ?? 'active'}
          className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="active">Ativo</option>
          <option value="inactive">Inativo</option>
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Verba de mídia (R$)
        </label>
        <input
          name="media_budget"
          type="number"
          step="0.01"
          min="0"
          defaultValue={defaultValues.media_budget ?? ''}
          className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      <fieldset>
        <legend className="block text-sm font-medium text-gray-700 mb-2">Plataformas</legend>
        <div className="flex gap-4 flex-wrap">
          {PLATFORMS.map((p) => (
            <label key={p} className="flex items-center gap-1.5 text-sm text-gray-700">
              <input
                type="checkbox"
                name="platforms"
                value={p}
                defaultChecked={defaultValues.platforms?.includes(p) ?? false}
                className="rounded"
              />
              {p.charAt(0).toUpperCase() + p.slice(1)}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label className="flex items-center gap-2 text-sm font-medium text-gray-700 cursor-pointer">
          <input
            type="checkbox"
            name="has_external_crm"
            value="true"
            defaultChecked={defaultValues.has_external_crm ?? false}
            className="rounded"
          />
          Possui CRM externo
        </label>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Gestor</label>
        <select
          name="gestor_id"
          defaultValue={defaultValues.gestor_id ?? ''}
          className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">— Nenhum —</option>
          {internalProfiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name ?? p.id}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Social Media</label>
        <select
          name="social_media_id"
          defaultValue={defaultValues.social_media_id ?? ''}
          className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">— Nenhum —</option>
          {internalProfiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name ?? p.id}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Supervisor</label>
        <select
          name="supervisor_id"
          defaultValue={defaultValues.supervisor_id ?? ''}
          className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">— Nenhum —</option>
          {internalProfiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name ?? p.id}
            </option>
          ))}
        </select>
      </div>

      <div className="flex gap-3 pt-2">
        <button
          type="submit"
          disabled={isPending}
          className="bg-indigo-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
        >
          {isPending ? 'Salvando...' : submitLabel}
        </button>
        <button
          type="button"
          onClick={() => router.back()}
          className="border px-4 py-2 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          Cancelar
        </button>
      </div>
    </form>
  )
}
