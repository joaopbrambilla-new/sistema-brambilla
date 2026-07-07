import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import type { AppMetadata } from '@/types/database'
import ClientRow from '@/components/clientes/ClientRow'

export default async function ClientesPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') redirect('/pipeline')

  const { data: clients } = await supabase
    .from('clients')
    .select('id, name, status, media_budget, platforms')
    .order('name')

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Clientes</h1>
        <Link
          href="/clientes/novo"
          className="bg-indigo-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-indigo-700"
        >
          Novo Cliente
        </Link>
      </div>
      <div className="bg-white rounded-lg shadow divide-y">
        {clients?.map((client) => (
          <ClientRow key={client.id} client={client} userRole={metadata.role} />
        ))}
        {!clients?.length && (
          <p className="p-8 text-gray-500 text-center">Nenhum cliente cadastrado.</p>
        )}
      </div>
    </div>
  )
}
