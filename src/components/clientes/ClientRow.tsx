'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { softDeleteClient } from '@/app/(internal)/clientes/actions'
import type { UserRole } from '@/types/database'

interface ClientSummary {
  id: string
  name: string
  status: string
  media_budget: number | null
  platforms: string[] | null
}

interface Props {
  client: ClientSummary
  userRole: UserRole | undefined
}

export default function ClientRow({ client, userRole }: Props) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const canDelete = userRole === 'admin_master' || userRole === 'gestor'

  function handleDelete() {
    if (!confirm(`Tem certeza que deseja excluir "${client.name}"?`)) return
    startTransition(async () => {
      try {
        await softDeleteClient(client.id)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao excluir cliente')
      }
    })
  }

  return (
    <div>
      <div className="flex items-center justify-between p-4">
        <div>
          <Link
            href={`/clientes/${client.id}`}
            className="font-medium text-indigo-600 hover:text-indigo-800"
          >
            {client.name}
          </Link>
          <p className="text-sm text-gray-500">
            {client.status === 'active' ? 'Ativo' : 'Inativo'}
            {client.media_budget != null
              ? ` · R$ ${Number(client.media_budget).toLocaleString('pt-BR')}`
              : ''}
            {client.platforms?.length ? ` · ${client.platforms.join(', ')}` : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href={`/clientes/${client.id}/editar`}
            className="text-sm text-gray-600 hover:text-gray-800 border px-3 py-1 rounded"
          >
            Editar
          </Link>
          {canDelete && (
            <button
              onClick={handleDelete}
              disabled={isPending}
              className="text-sm text-red-600 hover:text-red-800 border border-red-200 px-3 py-1 rounded disabled:opacity-50"
            >
              {isPending ? 'Excluindo...' : 'Excluir'}
            </button>
          )}
        </div>
      </div>
      {error && <p className="text-red-600 text-sm px-4 pb-2">{error}</p>}
    </div>
  )
}
