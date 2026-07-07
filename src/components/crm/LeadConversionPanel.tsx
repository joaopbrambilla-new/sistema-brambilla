'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { requestConversion, approveConversion } from '@/app/(internal)/crm/detail-actions'
import type { LeadConversionStatus } from '@/types/database'

interface Props {
  leadId: string
  conversionStatus: LeadConversionStatus
  convertedToClientId: string | null
  canApprove?: boolean
}

export function LeadConversionPanel({ leadId, conversionStatus, convertedToClientId, canApprove = false }: Props) {
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleRequest() {
    if (!confirm('Solicitar conversão para cliente?')) return
    setError(null)
    startTransition(async () => {
      try {
        await requestConversion(leadId)
      } catch (e) {
        setError((e as Error).message)
      }
    })
  }

  function handleApprove(formData: FormData) {
    setError(null)
    startTransition(async () => {
      try {
        await approveConversion(leadId, formData)
      } catch (e) {
        setError((e as Error).message)
      }
    })
  }

  if (conversionStatus === 'converted' && convertedToClientId) {
    return (
      <div className="border rounded-lg p-4 bg-green-50">
        <h2 className="text-base font-semibold text-green-800 mb-2">Lead Convertido</h2>
        <Link
          href={`/clientes/${convertedToClientId}`}
          className="text-sm text-green-700 underline hover:text-green-900"
        >
          Ver ficha do cliente →
        </Link>
      </div>
    )
  }

  if (conversionStatus === 'pending_review') {
    return (
      <div className="border rounded-lg p-4 bg-yellow-50">
        <h2 className="text-base font-semibold text-yellow-800 mb-2">Aguardando aprovação</h2>
        <p className="text-sm text-yellow-700 mb-3">
          Conversão solicitada. Aguardando aprovação de gestor ou admin.
        </p>
        {canApprove && (
          <form action={handleApprove} className="space-y-2">
            <input
              name="client_name"
              required
              placeholder="Nome do novo cliente"
              className="w-full border rounded-md px-3 py-2 text-sm"
            />
            {error && <p className="text-xs text-red-600">{error}</p>}
            <button type="submit" disabled={isPending}
              className="w-full bg-green-600 text-white py-2 rounded-md text-sm hover:bg-green-700 disabled:opacity-50">
              {isPending ? 'Convertendo...' : 'Aprovar e criar cliente'}
            </button>
          </form>
        )}
        {!canApprove && (
          <p className="text-xs text-gray-500">Somente gestores e admins podem aprovar.</p>
        )}
      </div>
    )
  }

  return (
    <div className="border rounded-lg p-4">
      <h2 className="text-base font-semibold mb-2">Conversão</h2>
      <p className="text-sm text-gray-600 mb-3">Converter este lead em cliente.</p>
      {error && <p className="text-xs text-red-600 mb-2">{error}</p>}
      <button
        onClick={handleRequest}
        disabled={isPending}
        className="w-full bg-indigo-600 text-white py-2 rounded-md text-sm hover:bg-indigo-700 disabled:opacity-50"
      >
        {isPending ? 'Solicitando...' : 'Solicitar conversão'}
      </button>
    </div>
  )
}
