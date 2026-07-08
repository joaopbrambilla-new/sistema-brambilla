import { redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import type { AppMetadata } from '@/types/database'

export default async function RelatoriosPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') redirect('/login')
  const organizationId = metadata.organization_id

  const { data: integrations } = await supabase
    .from('ad_integrations')
    .select('client_id, platform, account_id, token_expires_at, clients(id, name)')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false })

  // Group by client_id
  const byClient = new Map<string, { client: { id: string; name: string }; platforms: string[] }>()
  for (const row of integrations ?? []) {
    const client = row.clients as unknown as { id: string; name: string } | null
    if (!client) continue
    if (!byClient.has(client.id)) {
      byClient.set(client.id, { client, platforms: [] })
    }
    byClient.get(client.id)!.platforms.push(row.platform)
  }

  const entries = Array.from(byClient.values())

  return (
    <div className="p-6 max-w-4xl">
      <h1 className="text-xl font-semibold mb-6">Relatórios de Ads</h1>

      {entries.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <p className="text-sm">Nenhum cliente com integração de Ads conectada.</p>
          <p className="text-xs mt-1">
            Conecte Google Ads ou Meta na{' '}
            <Link href="/clientes" className="text-indigo-600 hover:underline">
              ficha do cliente
            </Link>
            .
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {entries.map(({ client, platforms }) => (
            <Link
              key={client.id}
              href={`/relatorios/${client.id}`}
              className="flex items-center justify-between p-4 border rounded-lg bg-white hover:border-indigo-300 hover:shadow-sm transition-all"
            >
              <span className="font-medium text-gray-800">{client.name}</span>
              <div className="flex gap-2">
                {platforms.map(p => (
                  <span
                    key={p}
                    className="text-xs px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700"
                  >
                    {p === 'google_ads' ? 'Google Ads' : 'Meta Ads'}
                  </span>
                ))}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
