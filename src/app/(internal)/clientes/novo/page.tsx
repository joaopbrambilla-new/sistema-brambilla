import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import type { AppMetadata } from '@/types/database'
import ClientForm from '@/components/clientes/ClientForm'
import { createClient as createClientAction } from '../actions'

export default async function NovoClientePage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') redirect('/pipeline')

  const { data: internalProfiles } = await supabase
    .from('profiles')
    .select('id, full_name, role')
    .eq('user_type', 'internal')
    .order('full_name')

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-6">Novo Cliente</h1>
      <ClientForm
        internalProfiles={internalProfiles ?? []}
        action={createClientAction}
        submitLabel="Criar Cliente"
      />
    </div>
  )
}
