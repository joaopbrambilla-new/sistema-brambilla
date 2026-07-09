import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import type { AppMetadata, UserRole, UazapiInstance } from '@/types/database'
import UazapiPanel from '@/components/configuracoes/UazapiPanel'
import OrgSecretsPanel from '@/components/configuracoes/OrgSecretsPanel'

export default async function IntegracoesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const metadata = user.app_metadata as AppMetadata
  if ((metadata.role as UserRole) !== 'admin_master') redirect('/configuracoes/relatorios')

  const admin = createAdminClient()

  const [
    { data: instances },
    { data: secretRows },
    { data: org },
  ] = await Promise.all([
    supabase
      .from('uazapi_instances')
      .select('id, organization_id, label, number, base_url, is_active, created_at, updated_at')
      .eq('organization_id', metadata.organization_id)
      .order('created_at'),
    admin
      .from('org_secrets')
      .select('key')
      .eq('organization_id', metadata.organization_id),
    supabase
      .from('organizations')
      .select('settings')
      .eq('id', metadata.organization_id)
      .single(),
  ])

  const existingKeys = (secretRows ?? []).map(r => r.key)
  const settings = (org?.settings as Record<string, unknown>) ?? {}
  const aiProvider = (settings.ai_provider as 'gemini' | 'openai') ?? 'gemini'

  return (
    <div className="p-6 max-w-3xl space-y-10">
      <div>
        <Link href="/configuracoes" className="text-sm text-gray-500 hover:text-gray-700">
          ← Configurações
        </Link>
        <h1 className="text-2xl font-bold mt-1">Integrações</h1>
      </div>

      <section className="bg-white border border-gray-200 rounded-xl p-6">
        <UazapiPanel instances={(instances ?? []) as UazapiInstance[]} />
      </section>

      <section className="bg-white border border-gray-200 rounded-xl p-6">
        <OrgSecretsPanel existingKeys={existingKeys} aiProvider={aiProvider} />
      </section>
    </div>
  )
}
