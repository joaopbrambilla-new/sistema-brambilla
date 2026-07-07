'use client'

import { useState, useTransition } from 'react'
import { updateUserRole, deleteUser } from '@/app/(internal)/admin/actions'
import type { Profile, UserRole } from '@/types/database'

const ROLES: { value: UserRole; label: string }[] = [
  { value: 'admin_master', label: 'Admin Master' },
  { value: 'gestor', label: 'Gestor' },
  { value: 'sdr', label: 'SDR' },
  { value: 'designer', label: 'Designer' },
  { value: 'editor', label: 'Editor' },
]

export function UserRow({
  profile,
  currentUserId,
}: {
  profile: Profile
  currentUserId: string
}) {
  const isSelf = profile.id === currentUserId
  const [isPending, startTransition] = useTransition()

  function handleRoleChange(newRole: UserRole) {
    if (newRole === profile.role) return
    startTransition(() => updateUserRole(profile.id, newRole))
  }

  function handleDelete() {
    if (!confirm(`Remover ${profile.full_name ?? 'este usuário'}? Esta ação não pode ser desfeita.`)) return
    startTransition(() => deleteUser(profile.id))
  }

  return (
    <tr className="hover:bg-gray-50 transition-colors">
      <td className="px-4 py-3 text-sm text-gray-900">
        {profile.full_name ?? <span className="text-gray-400 italic">sem nome</span>}
        {isSelf && (
          <span className="ml-2 text-xs text-indigo-600 font-medium">(você)</span>
        )}
      </td>
      <td className="px-4 py-3">
        <select
          value={profile.role ?? ''}
          onChange={e => handleRoleChange(e.target.value as UserRole)}
          disabled={isPending || isSelf}
          className="text-sm border border-gray-300 rounded px-2 py-1 bg-white disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {ROLES.map(r => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
      </td>
      <td className="px-4 py-3 text-right">
        <button
          onClick={handleDelete}
          disabled={isPending || isSelf}
          className="text-sm text-red-600 hover:text-red-800 hover:underline disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isPending ? 'Removendo...' : 'Remover'}
        </button>
      </td>
    </tr>
  )
}
