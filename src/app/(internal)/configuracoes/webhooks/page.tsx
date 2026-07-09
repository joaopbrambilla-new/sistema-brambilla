import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import type { AppMetadata, UserRole, WebhookRoute, RawLead } from '@/types/database'
import WebhooksClient from './WebhooksClient'

export default async function WebhooksPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const metadata = user.app_metadata as AppMetadata
  if ((metadata.role as UserRole) !== 'admin_master') redirect('/configuracoes/relatorios')

  const admin = createAdminClient()

  const [
    { data: routes },
    { data: pipelines },
    { data: rawLeads },
  ] = await Promise.all([
    supabase
      .from('webhook_routes')
      .select('*')
      .eq('organization_id', metadata.organization_id)
      .order('source'),
    supabase
      .from('pipelines')
      .select('id, name')
      .eq('organization_id', metadata.organization_id)
      .order('name'),
    admin
      .from('raw_leads')
      .select('id, source, external_id, status, error_message, created_at, payload')
      .eq('organization_id', metadata.organization_id)
      .order('created_at', { ascending: false })
      .limit(100),
  ])

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? ''
  const webhookUrl = `${appUrl}/api/webhooks/leads?organization_id=${metadata.organization_id}`

  return (
    <div className="p-6 max-w-4xl space-y-8">
      <div>
        <Link href="/configuracoes" className="text-sm text-gray-500 hover:text-gray-700">
          ← Configurações
        </Link>
        <h1 className="text-2xl font-bold mt-1">Webhooks</h1>
      </div>

      {/* URL de entrada */}
      <section className="bg-white border border-gray-200 rounded-xl p-6">
        <h2 className="font-semibold text-gray-800 mb-3">URL de entrada</h2>
        <p className="text-sm text-gray-500 mb-3">
          Configure esta URL nos seus provedores (Meta Lead Ads, Google, Make.com, etc.).
        </p>
        <div className="flex items-center gap-2">
          <code className="flex-1 text-sm bg-gray-50 border rounded-md px-3 py-2 font-mono break-all select-all">
            {webhookUrl}
          </code>
        </div>
        <p className="text-xs text-gray-400 mt-2">
          Header obrigatório: <code className="bg-gray-100 px-1 rounded">X-Webhook-Secret: &lt;WEBHOOK_SECRET&gt;</code>
        </p>
      </section>

      <WebhooksClient
        routes={(routes ?? []) as WebhookRoute[]}
        pipelines={pipelines ?? []}
        rawLeads={(rawLeads ?? []) as RawLead[]}
      />
    </div>
  )
}
