import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import Link from 'next/link'
import type { AppMetadata } from '@/types/database'

export default async function ExternalLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'external') redirect('/dashboard')

  const clientId = metadata.client_id as string | undefined
  let clientName = 'Portal do Cliente'
  if (clientId) {
    const adminSupabase = createAdminClient()
    const { data: client } = await adminSupabase
      .from('clients')
      .select('name')
      .eq('id', clientId)
      .is('deleted_at', null)
      .single()
    if (client?.name) clientName = client.name
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <span className="font-bold text-sm text-gray-900">Brambilla Digital</span>
          <nav className="flex gap-4">
            <Link
              href="/pipeline"
              className="text-sm text-gray-600 hover:text-gray-900"
            >
              Pipeline
            </Link>
            <Link
              href="/leads"
              className="text-sm text-gray-600 hover:text-gray-900"
            >
              Leads
            </Link>
          </nav>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm text-gray-500">{clientName}</span>
          <form action="/auth/signout" method="POST">
            <button
              type="submit"
              className="text-xs text-gray-500 hover:text-gray-700"
            >
              Sair
            </button>
          </form>
        </div>
      </header>
      <main className="max-w-6xl mx-auto p-6">{children}</main>
    </div>
  )
}
