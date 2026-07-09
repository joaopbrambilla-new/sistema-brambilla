'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { softDeleteClient } from '@/app/(internal)/clientes/actions'

interface Props {
  clientId: string
  clientName: string
}

export default function ArchiveClientButton({ clientId, clientName }: Props) {
  const [confirming, setConfirming] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  function handleArchive() {
    setError(null)
    startTransition(async () => {
      try {
        await softDeleteClient(clientId)
        router.push('/clientes')
      } catch (err) {
        setError((err as Error).message)
        setConfirming(false)
      }
    })
  }

  if (confirming) {
    return (
      <div className="flex flex-col items-end gap-1">
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-600">Arquivar <strong>{clientName}</strong>?</span>
          <button
            onClick={() => setConfirming(false)}
            disabled={isPending}
            className="border px-3 py-1.5 rounded-md text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            onClick={handleArchive}
            disabled={isPending}
            className="bg-amber-500 text-white px-3 py-1.5 rounded-md text-sm font-medium hover:bg-amber-600 disabled:opacity-50"
          >
            {isPending ? 'Arquivando…' : 'Confirmar'}
          </button>
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    )
  }

  return (
    <button
      onClick={() => setConfirming(true)}
      className="border border-gray-200 px-4 py-2 rounded-md text-sm font-medium text-gray-500 hover:bg-gray-50 hover:text-amber-600 hover:border-amber-300 shrink-0"
    >
      Arquivar cliente
    </button>
  )
}
