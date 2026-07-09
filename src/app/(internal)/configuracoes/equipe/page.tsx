import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { UserRow } from '@/components/admin/UserRow'
import { InviteForm } from '@/components/admin/InviteForm'
import type { AppMetadata, Profile, UserRole } from '@/types/database'

export default async function EquipePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const metadata = user.app_metadata as AppMetadata
  if ((metadata.role as UserRole) !== 'admin_master') redirect('/configuracoes/relatorios')

  const { data: profiles } = await supabase
    .from('profiles')
    .select('*')
    .eq('organization_id', metadata.organization_id)
    .eq('user_type', 'internal')
    .order('full_name')

  return (
    <div className="p-6 max-w-4xl space-y-8">
      <div>
        <Link href="/configuracoes" className="text-sm text-gray-500 hover:text-gray-700">
          ← Configurações
        </Link>
        <h1 className="text-2xl font-bold mt-1">Equipe</h1>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                Nome
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                Papel
              </th>
              <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">
                Ações
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {profiles?.map(profile => (
              <UserRow
                key={profile.id}
                profile={profile as Profile}
                currentUserId={user.id}
              />
            ))}
            {(!profiles || profiles.length === 0) && (
              <tr>
                <td colSpan={3} className="px-4 py-6 text-center text-sm text-gray-400">
                  Nenhum membro encontrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Convidar membro</h2>
        <InviteForm />
      </div>
    </div>
  )
}
