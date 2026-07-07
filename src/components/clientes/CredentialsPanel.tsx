'use client'

import { useState, useTransition } from 'react'
import {
  createCredential,
  updateCredential,
  deleteCredential,
  revealPassword,
} from '@/app/(internal)/clientes/[id]/credential-actions'
import type { ClientCredential } from '@/types/database'

interface Props {
  clientId: string
  credentials: ClientCredential[]
}

interface CredentialFormProps {
  defaultValues?: { label?: string; username?: string; notes?: string }
  isEditing?: boolean
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void
  onCancel: () => void
  isPending: boolean
}

function CredentialForm({
  defaultValues = {},
  isEditing = false,
  onSubmit,
  onCancel,
  isPending,
}: CredentialFormProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">
          Rótulo <span className="text-red-500">*</span>
        </label>
        <input
          name="label"
          required
          defaultValue={defaultValues.label ?? ''}
          className="w-full border rounded px-3 py-2 text-sm"
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Usuário / Login</label>
        <input
          name="username"
          defaultValue={defaultValues.username ?? ''}
          className="w-full border rounded px-3 py-2 text-sm"
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">
          Senha{isEditing ? ' (deixe em branco para manter)' : ''}
        </label>
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          className="w-full border rounded px-3 py-2 text-sm"
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Notas</label>
        <textarea
          name="notes"
          defaultValue={defaultValues.notes ?? ''}
          rows={2}
          className="w-full border rounded px-3 py-2 text-sm"
        />
      </div>
      <div className="flex gap-2 pt-1">
        <button
          type="submit"
          disabled={isPending}
          className="bg-indigo-600 text-white px-3 py-1.5 rounded text-sm disabled:opacity-50"
        >
          {isPending ? 'Salvando...' : 'Salvar'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="border px-3 py-1.5 rounded text-sm text-gray-700"
        >
          Cancelar
        </button>
      </div>
    </form>
  )
}

export default function CredentialsPanel({ clientId, credentials }: Props) {
  const [isPending, startTransition] = useTransition()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)

  function handleAdd(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    const formData = new FormData(e.currentTarget)
    startTransition(async () => {
      try {
        await createCredential(clientId, formData)
        setIsAdding(false)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao criar credencial')
      }
    })
  }

  function handleUpdate(credentialId: string) {
    return (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault()
      setError(null)
      const formData = new FormData(e.currentTarget)
      startTransition(async () => {
        try {
          await updateCredential(credentialId, clientId, formData)
          setEditingId(null)
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Erro ao atualizar credencial')
        }
      })
    }
  }

  function handleDelete(credentialId: string, label: string) {
    if (!confirm(`Excluir a credencial "${label}"?`)) return
    setError(null)
    startTransition(async () => {
      try {
        await deleteCredential(credentialId, clientId)
        setRevealedPasswords((prev) => {
          const next = { ...prev }
          delete next[credentialId]
          return next
        })
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao excluir credencial')
      }
    })
  }

  function handleReveal(credentialId: string) {
    setError(null)
    startTransition(async () => {
      try {
        const password = await revealPassword(credentialId, clientId)
        setRevealedPasswords((prev) => ({ ...prev, [credentialId]: password }))
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao revelar senha')
      }
    })
  }

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold">Acessos e Senhas</h2>
        <button
          onClick={() => { setIsAdding(true); setError(null) }}
          className="text-sm text-indigo-600 hover:text-indigo-800"
        >
          + Adicionar
        </button>
      </div>

      {error && <p className="text-red-600 text-sm mb-3 bg-red-50 p-2 rounded">{error}</p>}

      {isAdding && (
        <div className="border rounded-md p-4 mb-4">
          <CredentialForm
            onSubmit={handleAdd}
            onCancel={() => setIsAdding(false)}
            isPending={isPending}
          />
        </div>
      )}

      <div className="space-y-3">
        {credentials.map((cred) => (
          <div key={cred.id} className="border rounded-md p-4">
            {editingId === cred.id ? (
              <CredentialForm
                defaultValues={{
                  label: cred.label,
                  username: cred.username ?? '',
                  notes: cred.notes ?? '',
                }}
                isEditing
                onSubmit={handleUpdate(cred.id)}
                onCancel={() => setEditingId(null)}
                isPending={isPending}
              />
            ) : (
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <p className="font-medium">{cred.label}</p>
                  {cred.username && (
                    <p className="text-sm text-gray-600 mt-0.5">
                      Usuário: <span className="font-mono">{cred.username}</span>
                    </p>
                  )}
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-sm text-gray-600">Senha:</span>
                    {revealedPasswords[cred.id] !== undefined ? (
                      <code className="text-sm bg-gray-100 px-2 py-0.5 rounded font-mono">
                        {revealedPasswords[cred.id] || '(sem senha)'}
                      </code>
                    ) : (
                      <button
                        onClick={() => handleReveal(cred.id)}
                        disabled={isPending}
                        className="text-xs text-indigo-600 hover:text-indigo-800 disabled:opacity-50 underline"
                      >
                        Revelar
                      </button>
                    )}
                  </div>
                  {cred.notes && (
                    <p className="text-sm text-gray-500 mt-1">{cred.notes}</p>
                  )}
                </div>
                <div className="flex gap-3 shrink-0">
                  <button
                    onClick={() => { setEditingId(cred.id); setError(null) }}
                    className="text-xs text-gray-500 hover:text-gray-700"
                  >
                    Editar
                  </button>
                  <button
                    onClick={() => handleDelete(cred.id, cred.label)}
                    disabled={isPending}
                    className="text-xs text-red-500 hover:text-red-700 disabled:opacity-50"
                  >
                    Excluir
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
        {credentials.length === 0 && !isAdding && (
          <p className="text-sm text-gray-500 text-center py-6">
            Nenhuma credencial cadastrada.
          </p>
        )}
      </div>
    </div>
  )
}
