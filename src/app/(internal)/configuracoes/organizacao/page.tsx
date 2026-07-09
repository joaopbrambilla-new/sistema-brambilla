import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import type { AppMetadata, UserRole } from '@/types/database'
import { updateOrganizationName } from './actions'

export default async function OrganizacaoPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const metadata = user.app_metadata as AppMetadata
  if ((metadata.role as UserRole) !== 'admin_master') redirect('/configuracoes/relatorios')

  const { data: org } = await supabase
    .from('organizations')
    .select('name, slug, plan')
    .eq('id', metadata.organization_id)
    .single()

  if (!org) redirect('/dashboard')

  return (
    <div className="p-6 max-w-xl">
      <div className="mb-6">
        <Link href="/configuracoes" className="text-sm text-gray-500 hover:text-gray-700">
          ← Configurações
        </Link>
        <h1 className="text-2xl font-bold mt-1">Organização</h1>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-6">
        {/* Nome — editável */}
        <form action={updateOrganizationName} className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Nome da agência
            </label>
            <input
              name="name"
              required
              defaultValue={org.name}
              className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <button
            type="submit"
            className="bg-indigo-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-indigo-700"
          >
            Salvar nome
          </button>
        </form>

        <hr />

        {/* Slug — read-only */}
        <div>
          <p className="text-sm font-medium text-gray-700 mb-1">Slug</p>
          <p className="text-sm text-gray-500 font-mono bg-gray-50 border rounded-md px-3 py-2">
            {org.slug}
          </p>
          <p className="text-xs text-gray-400 mt-1">O slug não pode ser alterado.</p>
        </div>

        {/* Plano — read-only */}
        <div>
          <p className="text-sm font-medium text-gray-700 mb-1">Plano</p>
          <p className="text-sm text-gray-500 bg-gray-50 border rounded-md px-3 py-2 capitalize">
            {org.plan}
          </p>
        </div>
      </div>
    </div>
  )
}
