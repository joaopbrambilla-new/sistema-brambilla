'use client'

import { useState, useTransition } from 'react'
import {
  createUazapiInstance,
  updateUazapiInstance,
  deleteUazapiInstance,
  testUazapiConnection,
} from '@/app/(internal)/configuracoes/integracoes/uazapi-actions'
import type { UazapiInstance } from '@/types/database'

interface Props {
  instances: UazapiInstance[]
}

interface FormFields {
  label: string
  number: string
  base_url: string
  token: string
  is_active: boolean
}

const EMPTY_FORM: FormFields = { label: '', number: '', base_url: '', token: '', is_active: true }

const inputCls = 'w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500'

interface InstanceFormProps {
  initialLabel: string
  initialNumber: string
  initialBaseUrl: string
  initialIsActive: boolean
  isTokenRequired: boolean
  isPending: boolean
  error: string | null
  submitLabel: string
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void
  onCancel: () => void
}

function InstanceForm({
  initialLabel,
  initialNumber,
  initialBaseUrl,
  initialIsActive,
  isTokenRequired,
  isPending,
  error,
  submitLabel,
  onSubmit,
  onCancel,
}: InstanceFormProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-3 border rounded-lg p-4 bg-gray-50">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Rótulo *</label>
          <input name="label" required defaultValue={initialLabel} className={inputCls} placeholder="Ex: Recepção de Leads" />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Número *</label>
          <input name="number" required defaultValue={initialNumber} className={inputCls} placeholder="+55 11 99999-9999" />
        </div>
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">URL base da Uazapi *</label>
        <input name="base_url" required defaultValue={initialBaseUrl} className={inputCls} placeholder="https://api.uazapi.com" />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">
          Token {isTokenRequired ? '*' : '(deixe em branco para manter)'}
        </label>
        <input name="token" type="password" required={isTokenRequired} defaultValue="" className={inputCls} autoComplete="new-password" />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Status</label>
        <select name="is_active" defaultValue={initialIsActive ? 'true' : 'false'} className={inputCls}>
          <option value="true">Ativa</option>
          <option value="false">Inativa</option>
        </select>
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={isPending} className="bg-indigo-600 text-white px-3 py-1.5 rounded text-sm disabled:opacity-50">
          {isPending ? 'Salvando…' : submitLabel}
        </button>
        <button type="button" onClick={onCancel} className="border px-3 py-1.5 rounded text-sm text-gray-700">
          Cancelar
        </button>
      </div>
    </form>
  )
}

export default function UazapiPanel({ instances }: Props) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<FormFields>(EMPTY_FORM)
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; message: string }>>({})

  function openAdd() {
    setForm(EMPTY_FORM)
    setIsAdding(true)
    setError(null)
  }

  function openEdit(inst: UazapiInstance) {
    setForm({ label: inst.label, number: inst.number, base_url: inst.base_url, token: '', is_active: inst.is_active })
    setEditingId(inst.id)
    setError(null)
  }

  function handleAdd(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    const fd = new FormData(e.currentTarget)
    startTransition(async () => {
      try {
        await createUazapiInstance(fd)
        setIsAdding(false)
        setForm(EMPTY_FORM)
      } catch (err) {
        setError((err as Error).message)
      }
    })
  }

  function handleUpdate(id: string) {
    return (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault()
      setError(null)
      const fd = new FormData(e.currentTarget)
      startTransition(async () => {
        try {
          await updateUazapiInstance(id, fd)
          setEditingId(null)
        } catch (err) {
          setError((err as Error).message)
        }
      })
    }
  }

  function handleDelete(id: string, label: string) {
    if (!confirm(`Remover instância "${label}"?`)) return
    setError(null)
    startTransition(async () => {
      try { await deleteUazapiInstance(id) }
      catch (err) { setError((err as Error).message) }
    })
  }

  function handleTest(id: string) {
    startTransition(async () => {
      const result = await testUazapiConnection(id)
      setTestResults(prev => ({ ...prev, [id]: result }))
    })
  }

  function handleCancel() {
    setIsAdding(false)
    setEditingId(null)
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold text-gray-800">WhatsApp — Uazapi</h3>
        <button onClick={openAdd} className="text-sm text-indigo-600 hover:text-indigo-800">
          + Adicionar instância
        </button>
      </div>

      {isAdding && (
        <div className="mb-4">
          <InstanceForm
            initialLabel={form.label}
            initialNumber={form.number}
            initialBaseUrl={form.base_url}
            initialIsActive={form.is_active}
            isTokenRequired={true}
            isPending={isPending}
            error={error}
            submitLabel="Criar instância"
            onSubmit={handleAdd}
            onCancel={handleCancel}
          />
        </div>
      )}

      <div className="space-y-3">
        {instances.map(inst => (
          <div key={inst.id} className="border rounded-lg p-4">
            {editingId === inst.id ? (
              <InstanceForm
                initialLabel={form.label}
                initialNumber={form.number}
                initialBaseUrl={form.base_url}
                initialIsActive={form.is_active}
                isTokenRequired={false}
                isPending={isPending}
                error={error}
                submitLabel="Salvar"
                onSubmit={handleUpdate(inst.id)}
                onCancel={handleCancel}
              />
            ) : (
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-sm">{inst.label}</p>
                    <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${inst.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                      {inst.is_active ? 'Ativa' : 'Inativa'}
                    </span>
                    {testResults[inst.id] && (
                      <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${testResults[inst.id].ok ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                        {testResults[inst.id].message}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">{inst.number} · {inst.base_url}</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button onClick={() => handleTest(inst.id)} disabled={isPending} className="text-xs text-gray-500 hover:text-indigo-600 border px-2 py-1 rounded disabled:opacity-50">
                    Testar
                  </button>
                  <button onClick={() => openEdit(inst)} className="text-xs text-gray-500 hover:text-gray-700">
                    Editar
                  </button>
                  <button onClick={() => handleDelete(inst.id, inst.label)} disabled={isPending} className="text-xs text-red-500 hover:text-red-700 disabled:opacity-50">
                    Remover
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
        {instances.length === 0 && !isAdding && (
          <p className="text-sm text-gray-400 text-center py-4">Nenhuma instância configurada.</p>
        )}
      </div>
    </div>
  )
}
