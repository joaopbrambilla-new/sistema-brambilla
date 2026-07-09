import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { CreateRequestForm } from '@/components/criativos/CreateRequestForm'
import type { AppMetadata, UserRole } from '@/types/database'

const MANAGER_ROLES: UserRole[] = ['admin_master', 'gestor']

export default async function NovoCriativoPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') redirect('/pipeline')
  const role = metadata.role as UserRole
  const organizationId = metadata.organization_id

  if (!MANAGER_ROLES.includes(role)) redirect('/criativos')

  const [{ data: clients }, { data: members }] = await Promise.all([
    supabase
      .from('clients')
      .select('id, name')
      .is('deleted_at', null)
      .order('name', { ascending: true }),
    supabase
      .from('profiles')
      .select('id, full_name')
      .eq('user_type', 'internal')
      .eq('organization_id', organizationId)
      .order('full_name', { ascending: true }),
  ])

  return (
    <div className="p-6 max-w-2xl">
      <div className="mb-6">
        <a href="/criativos" className="text-sm text-gray-500 hover:text-gray-700">← Criativos</a>
        <h1 className="text-xl font-semibold mt-2">Nova solicitação de criativo</h1>
      </div>
      <CreateRequestForm clients={clients ?? []} members={members ?? []} />
    </div>
  )
}
