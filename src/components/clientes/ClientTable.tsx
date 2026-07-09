'use client'

import { useState, useTransition, useRef } from 'react'
import Link from 'next/link'
import { updateClientFields, type ClientFieldUpdate } from '@/app/(internal)/clientes/client-field-actions'
import { softDeleteClient, restoreClient, hardDeleteClient } from '@/app/(internal)/clientes/actions'
import type { ClientSituacaoOperacional, ClientRiscoNivel, ClientFormaPagamento, UserRole } from '@/types/database'

export interface ClientTableRow {
  id: string
  name: string
  status: 'active' | 'inactive'
  situacao_operacional: ClientSituacaoOperacional
  risco_nivel: ClientRiscoNivel | null
  risco_motivo: string | null
  forma_pagamento: ClientFormaPagamento | null
  platforms: string[] | null
  verba_google: number | null
  verba_meta: number | null
  link_conta_google: string | null
  link_conta_meta: string | null
  link_site: string | null
  gestor_id: string | null
  gestor: { id: string; full_name: string | null } | null
}

interface Profile { id: string; full_name: string | null }

interface Props {
  clients: ClientTableRow[]
  profiles: Profile[]
  userRole: UserRole | undefined
  isArchivedView?: boolean
}

const SITUACAO_LABELS: Record<ClientSituacaoOperacional, string> = {
  rodando: 'Rodando',
  pausado: 'Pausado',
}

const SITUACAO_COLORS: Record<ClientSituacaoOperacional, string> = {
  rodando: 'text-green-700 bg-green-50',
  pausado: 'text-gray-600 bg-gray-100',
}

const RISCO_LABELS: Record<ClientRiscoNivel, string> = {
  baixo: 'Baixo',
  atencao: 'Atenção',
  problema: 'Problema',
  sem_vendas: 'Sem vendas',
}

const RISCO_COLORS: Record<ClientRiscoNivel, string> = {
  baixo: 'text-green-700 bg-green-50',
  atencao: 'text-yellow-700 bg-yellow-50',
  problema: 'text-red-700 bg-red-50',
  sem_vendas: 'text-orange-700 bg-orange-50',
}

const PAGAMENTO_LABELS: Record<ClientFormaPagamento, string> = {
  cartao_credito: 'Cartão',
  boleto_pix: 'Boleto/Pix',
}

const PLATFORM_LABELS: Record<string, string> = {
  meta: 'Meta',
  google: 'Google',
  tiktok: 'TikTok',
  linkedin: 'LinkedIn',
}

const PLATFORM_COLORS: Record<string, string> = {
  meta: 'bg-blue-100 text-blue-700',
  google: 'bg-green-100 text-green-700',
  tiktok: 'bg-pink-100 text-pink-700',
  linkedin: 'bg-sky-100 text-sky-700',
}

const RISCO_MOTIVOS = [
  'Campanha Instável', 'Poucos Leads', 'Grupo sem movimento',
  'Problemas Técnicos', 'Alinhar Expectativas Grupo',
]

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })

function formatVerba(v: number | null) {
  return v != null ? BRL.format(v) : '—'
}

// ── Inline-editable table row ──────────────────────────────────────────────

function Row({
  client,
  canManage,
  isAdminMaster,
  isArchivedView,
}: {
  client: ClientTableRow
  canManage: boolean
  isAdminMaster: boolean
  isArchivedView: boolean
}) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [editingVerbas, setEditingVerbas] = useState(false)
  const [editingMotivo, setEditingMotivo] = useState(false)
  const [editingPlatforms, setEditingPlatforms] = useState(false)
  const [localPlatforms, setLocalPlatforms] = useState<string[]>([])
  const [confirmingHardDelete, setConfirmingHardDelete] = useState(false)
  const [hardDeleteInput, setHardDeleteInput] = useState('')
  const vgRef = useRef<HTMLInputElement>(null)
  const vmRef = useRef<HTMLInputElement>(null)
  const motivoRef = useRef<HTMLInputElement>(null)

  function save(fields: ClientFieldUpdate) {
    setError(null)
    startTransition(async () => {
      try {
        await updateClientFields(client.id, fields)
        setEditingVerbas(false)
        setEditingMotivo(false)
        setEditingPlatforms(false)
      } catch (err) {
        setError((err as Error).message)
      }
    })
  }

  function saveVerbas() {
    save({
      verba_google: vgRef.current?.value ? Number(vgRef.current.value) : null,
      verba_meta: vmRef.current?.value ? Number(vmRef.current.value) : null,
    })
  }

  function handleArchive() {
    if (!confirm(`Arquivar "${client.name}"? O histórico será preservado e o cliente poderá ser restaurado.`)) return
    setError(null)
    startTransition(async () => {
      try { await softDeleteClient(client.id) }
      catch (err) { setError((err as Error).message) }
    })
  }

  function handleRestore() {
    setError(null)
    startTransition(async () => {
      try { await restoreClient(client.id) }
      catch (err) { setError((err as Error).message) }
    })
  }

  function handleHardDelete() {
    if (hardDeleteInput !== client.name) return
    setError(null)
    startTransition(async () => {
      try { await hardDeleteClient(client.id) }
      catch (err) { setError((err as Error).message) }
    })
  }

  const tdBase = 'px-3 py-2 text-sm align-middle border-b border-gray-100'
  const opaque = isPending ? 'opacity-50 pointer-events-none' : ''

  return (
    <tr className={`hover:bg-gray-50 ${opaque}`}>
      {/* Nome */}
      <td className={`${tdBase} font-medium min-w-[160px]`}>
        <Link href={`/clientes/${client.id}`} className="text-indigo-600 hover:underline">
          {client.name}
        </Link>
        {error && <p className="text-xs text-red-600 mt-0.5">{error}</p>}
      </td>

      {/* Responsável */}
      <td className={`${tdBase} text-gray-600 min-w-[120px]`}>
        {client.gestor?.full_name ?? <span className="text-gray-300">—</span>}
      </td>

      {/* Situação — select sempre visível */}
      <td className={`${tdBase} min-w-[110px]`}>
        <select
          value={client.situacao_operacional}
          onChange={e => save({ situacao_operacional: e.target.value as ClientSituacaoOperacional })}
          disabled={isPending}
          className={`text-xs font-medium px-2 py-0.5 rounded-full border-none cursor-pointer focus:outline-none focus:ring-1 focus:ring-indigo-400 ${SITUACAO_COLORS[client.situacao_operacional]}`}
        >
          {(Object.keys(SITUACAO_LABELS) as ClientSituacaoOperacional[]).map(k => (
            <option key={k} value={k}>{SITUACAO_LABELS[k]}</option>
          ))}
        </select>
      </td>

      {/* Plataformas */}
      <td className={`${tdBase} min-w-[120px]`}>
        {editingPlatforms ? (
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap gap-1">
              {(['meta', 'google', 'tiktok', 'linkedin'] as const).map(p => (
                <label key={p} className="flex items-center gap-1 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={localPlatforms.includes(p)}
                    onChange={e => setLocalPlatforms(prev =>
                      e.target.checked ? [...prev, p] : prev.filter(x => x !== p)
                    )}
                    className="rounded"
                  />
                  {PLATFORM_LABELS[p]}
                </label>
              ))}
            </div>
            <div className="flex gap-1 mt-1">
              <button
                onClick={() => save({ platforms: localPlatforms.length ? localPlatforms : null })}
                className="text-xs text-white bg-indigo-600 rounded px-2 py-0.5 hover:bg-indigo-700"
              >✓</button>
              <button
                onClick={() => setEditingPlatforms(false)}
                className="text-xs text-gray-500 hover:text-gray-700"
              >✕</button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => { setLocalPlatforms(client.platforms ?? []); setEditingPlatforms(true) }}
            className="flex flex-wrap gap-1 text-left w-full"
          >
            {client.platforms?.length
              ? client.platforms.map(p => (
                <span key={p} className={`text-xs px-1.5 py-0.5 rounded-full ${PLATFORM_COLORS[p] ?? 'bg-gray-100 text-gray-600'}`}>
                  {PLATFORM_LABELS[p] ?? p}
                </span>
              ))
              : <span className="text-gray-300 text-xs">—</span>
            }
          </button>
        )}
      </td>

      {/* Risco */}
      <td className={`${tdBase} min-w-[160px]`}>
        <div className="flex flex-col gap-1">
          <select
            value={client.risco_nivel ?? ''}
            onChange={e => save({ risco_nivel: (e.target.value || null) as ClientRiscoNivel | null })}
            disabled={isPending}
            className={`text-xs font-medium px-2 py-0.5 rounded-full border-none cursor-pointer focus:outline-none focus:ring-1 focus:ring-indigo-400 ${client.risco_nivel ? RISCO_COLORS[client.risco_nivel] : 'text-gray-400 bg-gray-50'}`}
          >
            <option value="">— Nenhum —</option>
            {(Object.keys(RISCO_LABELS) as ClientRiscoNivel[]).map(k => (
              <option key={k} value={k}>{RISCO_LABELS[k]}</option>
            ))}
          </select>
          {editingMotivo ? (
            <div className="flex gap-1 items-center">
              <input
                ref={motivoRef}
                list="risco-motivos-table"
                defaultValue={client.risco_motivo ?? ''}
                className="text-xs border rounded px-1 py-0.5 w-28 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                onKeyDown={e => {
                  if (e.key === 'Enter') save({ risco_motivo: motivoRef.current?.value || null })
                  if (e.key === 'Escape') setEditingMotivo(false)
                }}
                autoFocus
              />
              <datalist id="risco-motivos-table">
                {RISCO_MOTIVOS.map(m => <option key={m} value={m} />)}
              </datalist>
              <button onClick={() => save({ risco_motivo: motivoRef.current?.value || null })} className="text-xs text-indigo-600 hover:text-indigo-800">✓</button>
              <button onClick={() => setEditingMotivo(false)} className="text-xs text-gray-400 hover:text-gray-600">✕</button>
            </div>
          ) : (
            <button
              onClick={() => setEditingMotivo(true)}
              className="text-xs text-gray-400 hover:text-gray-600 text-left truncate max-w-[140px]"
              title={client.risco_motivo ?? 'Clique para adicionar motivo'}
            >
              {client.risco_motivo ?? <span className="italic">motivo…</span>}
            </button>
          )}
        </div>
      </td>

      {/* Forma de pagamento */}
      <td className={`${tdBase} min-w-[110px]`}>
        <select
          value={client.forma_pagamento ?? ''}
          onChange={e => save({ forma_pagamento: (e.target.value || null) as ClientFormaPagamento | null })}
          disabled={isPending}
          className="text-xs text-gray-600 bg-transparent border-none cursor-pointer focus:outline-none focus:ring-1 focus:ring-indigo-400 rounded"
        >
          <option value="">—</option>
          <option value="cartao_credito">Cartão</option>
          <option value="boleto_pix">Boleto/Pix</option>
        </select>
      </td>

      {/* Verbas */}
      <td className={`${tdBase} min-w-[160px]`}>
        {editingVerbas ? (
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1">
              <span className="text-xs text-gray-400 w-4">G</span>
              <input
                ref={vgRef}
                type="number"
                min="0"
                step="1"
                defaultValue={client.verba_google ?? ''}
                className="text-xs border rounded px-1 py-0.5 w-24 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                onKeyDown={e => { if (e.key === 'Enter') saveVerbas(); if (e.key === 'Escape') setEditingVerbas(false) }}
                autoFocus
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-xs text-gray-400 w-4">M</span>
              <input
                ref={vmRef}
                type="number"
                min="0"
                step="1"
                defaultValue={client.verba_meta ?? ''}
                className="text-xs border rounded px-1 py-0.5 w-24 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                onKeyDown={e => { if (e.key === 'Enter') saveVerbas(); if (e.key === 'Escape') setEditingVerbas(false) }}
              />
            </div>
            <div className="flex gap-1">
              <button onClick={saveVerbas} className="text-xs text-white bg-indigo-600 rounded px-2 py-0.5 hover:bg-indigo-700">✓</button>
              <button onClick={() => setEditingVerbas(false)} className="text-xs text-gray-500 hover:text-gray-700">✕</button>
            </div>
          </div>
        ) : (
          <button onClick={() => setEditingVerbas(true)} className="text-left space-y-0.5 w-full">
            <div className="text-xs text-gray-600">
              <span className="text-gray-400">G </span>{formatVerba(client.verba_google)}
            </div>
            <div className="text-xs text-gray-600">
              <span className="text-gray-400">M </span>{formatVerba(client.verba_meta)}
            </div>
          </button>
        )}
      </td>

      {/* Links */}
      <td className={`${tdBase} min-w-[90px]`}>
        <div className="flex gap-2">
          {client.link_conta_google && (
            <a href={client.link_conta_google} target="_blank" rel="noopener noreferrer"
              className="text-xs text-green-700 hover:underline font-medium" title="Google Ads">G↗</a>
          )}
          {client.link_conta_meta && (
            <a href={client.link_conta_meta} target="_blank" rel="noopener noreferrer"
              className="text-xs text-blue-700 hover:underline font-medium" title="Meta Ads">M↗</a>
          )}
          {client.link_site && (
            <a href={client.link_site} target="_blank" rel="noopener noreferrer"
              className="text-xs text-gray-600 hover:underline font-medium" title="Site">Site↗</a>
          )}
          {!client.link_conta_google && !client.link_conta_meta && !client.link_site && (
            <span className="text-gray-300 text-xs">—</span>
          )}
        </div>
      </td>

      {/* Ações */}
      <td className={`${tdBase} min-w-[140px]`}>
        {!isArchivedView ? (
          canManage && (
            <button
              onClick={handleArchive}
              disabled={isPending}
              className="text-xs text-gray-400 hover:text-amber-600 disabled:opacity-50"
            >
              Arquivar
            </button>
          )
        ) : (
          <div className="space-y-1">
            <div className="flex gap-2">
              {canManage && (
                <button
                  onClick={handleRestore}
                  disabled={isPending}
                  className="text-xs text-indigo-600 hover:text-indigo-800 disabled:opacity-50"
                >
                  Restaurar
                </button>
              )}
              {isAdminMaster && !confirmingHardDelete && (
                <button
                  onClick={() => { setConfirmingHardDelete(true); setHardDeleteInput('') }}
                  disabled={isPending}
                  className="text-xs text-red-500 hover:text-red-700 disabled:opacity-50"
                >
                  Excluir
                </button>
              )}
            </div>
            {confirmingHardDelete && (
              <div className="space-y-1 pt-1 border-t border-red-100">
                <p className="text-xs text-red-600 font-medium">Ação irreversível.</p>
                <p className="text-xs text-gray-500">Digite o nome para confirmar:</p>
                <input
                  value={hardDeleteInput}
                  onChange={e => setHardDeleteInput(e.target.value)}
                  placeholder={client.name}
                  className="text-xs border border-red-300 rounded px-1.5 py-0.5 w-full focus:outline-none focus:ring-1 focus:ring-red-400"
                />
                <div className="flex gap-1">
                  <button
                    onClick={handleHardDelete}
                    disabled={hardDeleteInput !== client.name || isPending}
                    className="text-xs bg-red-600 text-white rounded px-2 py-0.5 hover:bg-red-700 disabled:opacity-40"
                  >
                    Confirmar exclusão
                  </button>
                  <button
                    onClick={() => setConfirmingHardDelete(false)}
                    className="text-xs text-gray-400 hover:text-gray-600"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </td>
    </tr>
  )
}

// ── Main table component ───────────────────────────────────────────────────

export default function ClientTable({ clients, profiles, userRole, isArchivedView = false }: Props) {
  const canManage = userRole === 'admin_master' || userRole === 'gestor'
  const isAdminMaster = userRole === 'admin_master'
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'active' | 'inactive' | 'all'>(isArchivedView ? 'all' : 'active')
  const [situacaoFilter, setSituacaoFilter] = useState<'all' | ClientSituacaoOperacional>('all')
  const [riscoFilter, setRiscoFilter] = useState<'all' | ClientRiscoNivel | 'nenhum'>('all')
  const [plataformaFilter, setPlataformaFilter] = useState('all')
  const [responsavelFilter, setResponsavelFilter] = useState('all')

  const filtered = clients.filter(c => {
    if (statusFilter !== 'all' && c.status !== statusFilter) return false
    if (situacaoFilter !== 'all' && c.situacao_operacional !== situacaoFilter) return false
    if (riscoFilter === 'nenhum' && c.risco_nivel !== null) return false
    if (riscoFilter !== 'all' && riscoFilter !== 'nenhum' && c.risco_nivel !== riscoFilter) return false
    if (plataformaFilter !== 'all' && !c.platforms?.includes(plataformaFilter)) return false
    if (responsavelFilter !== 'all' && c.gestor_id !== responsavelFilter) return false
    if (search && !c.name.toLowerCase().includes(search.toLowerCase())) return false
    return true
  })

  const totalRodando = filtered.filter(c => c.situacao_operacional === 'rodando').length
  const totalVerba = filtered.reduce((sum, c) => sum + (c.verba_google ?? 0) + (c.verba_meta ?? 0), 0)

  const selectCls = 'text-sm border rounded-md px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white'

  return (
    <div className="space-y-3">
      {/* Summary */}
      <div className="flex gap-6 text-sm text-gray-600 bg-indigo-50 rounded-lg px-4 py-2.5">
        <span><strong className="text-indigo-700">{filtered.length}</strong> clientes visíveis</span>
        <span><strong className="text-green-700">{totalRodando}</strong> rodando</span>
        <span>Verba total: <strong className="text-gray-800">{BRL.format(totalVerba)}</strong></span>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 items-center">
        <input
          type="search"
          placeholder="Buscar por nome…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          className={`${selectCls} w-48`}
        />
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value as typeof statusFilter)} className={selectCls}>
          <option value="active">Ativos</option>
          <option value="inactive">Inativos</option>
          <option value="all">Todos os status</option>
        </select>
        <select value={situacaoFilter} onChange={e => setSituacaoFilter(e.target.value as typeof situacaoFilter)} className={selectCls}>
          <option value="all">Todas as situações</option>
          <option value="rodando">Rodando</option>
          <option value="pausado">Pausado</option>
        </select>
        <select value={riscoFilter} onChange={e => setRiscoFilter(e.target.value as typeof riscoFilter)} className={selectCls}>
          <option value="all">Todos os riscos</option>
          <option value="nenhum">Sem risco</option>
          <option value="baixo">Baixo</option>
          <option value="atencao">Atenção</option>
          <option value="problema">Problema</option>
          <option value="sem_vendas">Sem vendas</option>
        </select>
        <select value={plataformaFilter} onChange={e => setPlataformaFilter(e.target.value)} className={selectCls}>
          <option value="all">Todas as plataformas</option>
          <option value="meta">Meta</option>
          <option value="google">Google</option>
          <option value="tiktok">TikTok</option>
          <option value="linkedin">LinkedIn</option>
        </select>
        <select value={responsavelFilter} onChange={e => setResponsavelFilter(e.target.value)} className={selectCls}>
          <option value="all">Todos os responsáveis</option>
          {profiles.map(p => (
            <option key={p.id} value={p.id}>{p.full_name ?? p.id}</option>
          ))}
        </select>
        {(search || statusFilter !== 'active' || situacaoFilter !== 'all' || riscoFilter !== 'all' || plataformaFilter !== 'all' || responsavelFilter !== 'all') && (
          <button
            onClick={() => { setSearch(''); setStatusFilter('active'); setSituacaoFilter('all'); setRiscoFilter('all'); setPlataformaFilter('all'); setResponsavelFilter('all') }}
            className="text-sm text-gray-400 hover:text-gray-600"
          >
            Limpar filtros
          </button>
        )}
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border border-gray-200">
        <table className="w-full bg-white text-left">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              {['Nome', 'Responsável', 'Situação', 'Plataforma', 'Risco', 'Pagamento', 'Verbas', 'Links', ''].map(h => (
                <th key={h} className="px-3 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-sm text-gray-400">
                  Nenhum cliente encontrado com os filtros atuais.
                </td>
              </tr>
            ) : (
              filtered.map(c => (
                <Row
                  key={c.id}
                  client={c}
                  canManage={canManage}
                  isAdminMaster={isAdminMaster}
                  isArchivedView={isArchivedView}
                />
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
