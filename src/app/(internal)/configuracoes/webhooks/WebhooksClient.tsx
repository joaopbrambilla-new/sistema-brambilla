'use client'

import { useState, useTransition } from 'react'
import { createWebhookRoute, updateWebhookRoute, deleteWebhookRoute } from './actions'
import type { WebhookRoute, RawLead } from '@/types/database'

interface Pipeline { id: string; name: string }

interface Props {
  routes: WebhookRoute[]
  pipelines: Pipeline[]
  rawLeads: RawLead[]
}

const SOURCE_LABELS: Record<string, string> = {
  meta: 'Meta Lead Ads',
  google: 'Google Ads',
  make: 'Make.com',
  manual: 'Manual',
}

const STATUS_COLORS: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-700',
  processed: 'bg-green-100 text-green-700',
  error: 'bg-red-100 text-red-700',
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })
}

export default function WebhooksClient({ routes, pipelines, rawLeads }: Props) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState('all')
  const [sourceFilter, setSourceFilter] = useState('all')

  function handleAdd(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    const fd = new FormData(e.currentTarget)
    startTransition(async () => {
      try {
        await createWebhookRoute(fd)
        setIsAdding(false)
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
          await updateWebhookRoute(id, fd)
          setEditingId(null)
        } catch (err) {
          setError((err as Error).message)
        }
      })
    }
  }

  function handleDelete(id: string, source: string) {
    if (!confirm(`Remover rota para "${SOURCE_LABELS[source] ?? source}"?`)) return
    setError(null)
    startTransition(async () => {
      try { await deleteWebhookRoute(id) }
      catch (err) { setError((err as Error).message) }
    })
  }

  const usedSources = new Set(routes.map(r => r.source))
  const availableSources = (['meta', 'google', 'make', 'manual'] as const).filter(s => !usedSources.has(s))

  const filteredLeads = rawLeads.filter(l => {
    if (statusFilter !== 'all' && l.status !== statusFilter) return false
    if (sourceFilter !== 'all' && l.source !== sourceFilter) return false
    return true
  })

  const selectCls = 'border rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white'

  return (
    <>
      {/* Roteamento */}
      <section className="bg-white border border-gray-200 rounded-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-gray-800">Roteamento — fonte → pipeline</h2>
          {availableSources.length > 0 && (
            <button onClick={() => setIsAdding(true)} className="text-sm text-indigo-600 hover:text-indigo-800">
              + Adicionar regra
            </button>
          )}
        </div>

        {error && <p className="text-sm text-red-600 mb-3">{error}</p>}

        {isAdding && (
          <form onSubmit={handleAdd} className="border rounded-lg p-4 bg-gray-50 mb-4 flex flex-wrap gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Fonte</label>
              <select name="source" required className={selectCls}>
                {availableSources.map(s => (
                  <option key={s} value={s}>{SOURCE_LABELS[s]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Pipeline de destino</label>
              <select name="pipeline_id" required className={selectCls}>
                <option value="">— Selecione —</option>
                {pipelines.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <button type="submit" disabled={isPending} className="bg-indigo-600 text-white px-3 py-1.5 rounded text-sm disabled:opacity-50">
                {isPending ? '…' : 'Salvar'}
              </button>
              <button type="button" onClick={() => setIsAdding(false)} className="border px-3 py-1.5 rounded text-sm text-gray-700">
                Cancelar
              </button>
            </div>
          </form>
        )}

        <div className="divide-y">
          {routes.map(route => (
            <div key={route.id} className="py-3">
              {editingId === route.id ? (
                <form onSubmit={handleUpdate(route.id)} className="flex flex-wrap gap-3 items-end">
                  <div>
                    <p className="text-xs font-medium text-gray-600 mb-1">Fonte</p>
                    <p className="text-sm font-medium text-gray-700 bg-gray-50 border rounded px-2 py-1">
                      {SOURCE_LABELS[route.source] ?? route.source}
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Pipeline</label>
                    <select name="pipeline_id" defaultValue={route.pipeline_id} required className={selectCls}>
                      {pipelines.map(p => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Status</label>
                    <select name="is_active" defaultValue={route.is_active ? 'true' : 'false'} className={selectCls}>
                      <option value="true">Ativa</option>
                      <option value="false">Inativa</option>
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <button type="submit" disabled={isPending} className="bg-indigo-600 text-white px-3 py-1.5 rounded text-sm disabled:opacity-50">
                      {isPending ? '…' : 'Salvar'}
                    </button>
                    <button type="button" onClick={() => setEditingId(null)} className="border px-3 py-1.5 rounded text-sm text-gray-700">
                      Cancelar
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-medium text-gray-800">{SOURCE_LABELS[route.source] ?? route.source}</span>
                    <span className="text-gray-400">→</span>
                    <span className="text-sm text-gray-700">{pipelines.find(p => p.id === route.pipeline_id)?.name ?? route.pipeline_id}</span>
                    <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${route.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                      {route.is_active ? 'Ativa' : 'Inativa'}
                    </span>
                  </div>
                  <div className="flex gap-3">
                    <button onClick={() => setEditingId(route.id)} className="text-xs text-gray-500 hover:text-gray-700">Editar</button>
                    <button onClick={() => handleDelete(route.id, route.source)} disabled={isPending} className="text-xs text-red-500 hover:text-red-700 disabled:opacity-50">Remover</button>
                  </div>
                </div>
              )}
            </div>
          ))}
          {routes.length === 0 && !isAdding && (
            <p className="text-sm text-gray-400 text-center py-4">Nenhuma regra de roteamento configurada.</p>
          )}
        </div>
      </section>

      {/* Log raw_leads */}
      <section className="bg-white border border-gray-200 rounded-xl p-6">
        <h2 className="font-semibold text-gray-800 mb-4">Log de entradas (últimas 100)</h2>
        <div className="flex gap-3 mb-4">
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className={selectCls}>
            <option value="all">Todos os status</option>
            <option value="pending">Pendente</option>
            <option value="processed">Processado</option>
            <option value="error">Erro</option>
          </select>
          <select value={sourceFilter} onChange={e => setSourceFilter(e.target.value)} className={selectCls}>
            <option value="all">Todas as fontes</option>
            <option value="meta">Meta</option>
            <option value="google">Google</option>
            <option value="make">Make</option>
            <option value="manual">Manual</option>
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-gray-500 uppercase tracking-wide border-b">
              <tr>
                <th className="pb-2 text-left font-semibold pr-4">Data/hora</th>
                <th className="pb-2 text-left font-semibold pr-4">Fonte</th>
                <th className="pb-2 text-left font-semibold pr-4">Status</th>
                <th className="pb-2 text-left font-semibold">Payload / Erro</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filteredLeads.map(lead => {
                const payload = lead.payload as Record<string, unknown> | null
                const preview = payload
                  ? [payload.name, payload.phone].filter(Boolean).join(' · ') || JSON.stringify(payload).slice(0, 60)
                  : '—'
                return (
                  <tr key={lead.id} className="text-xs">
                    <td className="py-2 pr-4 text-gray-500 whitespace-nowrap">{formatDate(lead.created_at)}</td>
                    <td className="py-2 pr-4 text-gray-700">{SOURCE_LABELS[lead.source] ?? lead.source}</td>
                    <td className="py-2 pr-4">
                      <span className={`px-1.5 py-0.5 rounded-full font-medium ${STATUS_COLORS[lead.status] ?? 'bg-gray-100 text-gray-600'}`}>
                        {lead.status}
                      </span>
                    </td>
                    <td className="py-2 text-gray-600 max-w-xs truncate" title={lead.error_message ?? preview}>
                      {lead.error_message ? <span className="text-red-600">{lead.error_message}</span> : preview}
                    </td>
                  </tr>
                )
              })}
              {filteredLeads.length === 0 && (
                <tr><td colSpan={4} className="py-6 text-center text-gray-400">Nenhuma entrada encontrada.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
