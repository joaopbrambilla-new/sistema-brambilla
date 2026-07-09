'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import type { ClientSituacaoOperacional, ClientRiscoNivel, ClientFormaPagamento } from '@/types/database'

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
  situacao_operacional?: ClientSituacaoOperacional
  risco_nivel?: ClientRiscoNivel | null
  risco_motivo?: string | null
  forma_pagamento?: ClientFormaPagamento | null
  whatsapp_leads?: string | null
  link_site?: string | null
  verba_google?: number | null
  verba_meta?: number | null
  link_conta_google?: string | null
  link_conta_meta?: string | null
}

interface Props {
  internalProfiles: InternalProfile[]
  defaultValues?: DefaultValues
  action: (formData: FormData) => Promise<{ id: string } | void>
  submitLabel: string
}

const PLATFORMS = ['meta', 'google', 'tiktok', 'linkedin']

const RISCO_MOTIVOS_SUGERIDOS = [
  'Campanha Instável',
  'Poucos Leads',
  'Grupo sem movimento',
  'Problemas Técnicos',
  'Alinhar Expectativas Grupo',
]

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
    <form onSubmit={handleSubmit} className="space-y-6 max-w-2xl">
      {error && (
        <p className="text-red-600 text-sm bg-red-50 border border-red-200 p-3 rounded">
          {error}
        </p>
      )}

      {/* ── Identificação ── */}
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

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Status comercial</label>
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
          <label className="block text-sm font-medium text-gray-700 mb-1">Situação operacional</label>
          <select
            name="situacao_operacional"
            defaultValue={defaultValues.situacao_operacional ?? 'rodando'}
            className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="rodando">Rodando</option>
            <option value="pausado">Pausado</option>
          </select>
        </div>
      </div>

      {/* ── Risco ── */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Nível de risco</label>
          <select
            name="risco_nivel"
            defaultValue={defaultValues.risco_nivel ?? ''}
            className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">— Nenhum —</option>
            <option value="baixo">Baixo</option>
            <option value="atencao">Atenção</option>
            <option value="problema">Problema</option>
            <option value="sem_vendas">Sem vendas</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Motivo do risco</label>
          <input
            name="risco_motivo"
            list="risco-motivos"
            defaultValue={defaultValues.risco_motivo ?? ''}
            placeholder="Descreva ou escolha um motivo"
            className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <datalist id="risco-motivos">
            {RISCO_MOTIVOS_SUGERIDOS.map(m => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </div>
      </div>

      {/* ── Financeiro ── */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Verba Google Ads (R$)</label>
          <input
            name="verba_google"
            type="number"
            step="0.01"
            min="0"
            defaultValue={defaultValues.verba_google ?? ''}
            className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Verba Meta Ads (R$)</label>
          <input
            name="verba_meta"
            type="number"
            step="0.01"
            min="0"
            defaultValue={defaultValues.verba_meta ?? ''}
            className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Forma de pagamento</label>
        <select
          name="forma_pagamento"
          defaultValue={defaultValues.forma_pagamento ?? ''}
          className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">— Nenhuma —</option>
          <option value="cartao_credito">Cartão de crédito</option>
          <option value="boleto_pix">Boleto / Pix</option>
        </select>
      </div>

      {/* ── Plataformas ── */}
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

      {/* ── Links e contato ── */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">WhatsApp que recebe leads</label>
        <input
          name="whatsapp_leads"
          type="tel"
          defaultValue={defaultValues.whatsapp_leads ?? ''}
          placeholder="+55 11 99999-9999"
          className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Link do site</label>
        <input
          name="link_site"
          type="url"
          defaultValue={defaultValues.link_site ?? ''}
          placeholder="https://"
          className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Link conta Google Ads</label>
          <input
            name="link_conta_google"
            type="url"
            defaultValue={defaultValues.link_conta_google ?? ''}
            placeholder="https://"
            className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Link conta Meta Ads</label>
          <input
            name="link_conta_meta"
            type="url"
            defaultValue={defaultValues.link_conta_meta ?? ''}
            placeholder="https://"
            className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      {/* ── Equipe ── */}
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
