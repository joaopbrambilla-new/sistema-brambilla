import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import type { AppMetadata, UserRole } from '@/types/database'
import { updateReportSettings } from './actions'

const ALLOWED_ROLES: UserRole[] = ['admin_master', 'gestor']
const METRICS = [
  { key: 'impressoes', label: 'Impressões' },
  { key: 'cliques', label: 'Cliques' },
  { key: 'ctr', label: 'CTR' },
  { key: 'cpc', label: 'CPC' },
  { key: 'cpm', label: 'CPM' },
  { key: 'conversoes', label: 'Conversões' },
  { key: 'investimento', label: 'Investimento' },
]

export default async function RelatoriosConfigPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const metadata = user.app_metadata as AppMetadata
  const role = metadata.role as UserRole | undefined

  if (!role || !ALLOWED_ROLES.includes(role)) redirect('/dashboard')

  const { data: org } = await supabase
    .from('organizations')
    .select('settings')
    .eq('id', metadata.organization_id)
    .single()

  const settings = (org?.settings as Record<string, unknown>) ?? {}
  const reports = (settings.reports as { default_period?: string; metrics?: string[] }) ?? {}
  const defaultPeriod = reports.default_period ?? '30d'
  const activeMetrics: string[] = reports.metrics ?? METRICS.map(m => m.key)
  const aiProvider = (settings.ai_provider as string) ?? 'gemini'

  const backHref = role === 'admin_master' ? '/configuracoes' : '/relatorios'

  return (
    <div className="p-6 max-w-xl">
      <div className="mb-6">
        <Link href={backHref} className="text-sm text-gray-500 hover:text-gray-700">
          ← {role === 'admin_master' ? 'Configurações' : 'Relatórios'}
        </Link>
        <h1 className="text-2xl font-bold mt-1">Configurações de Relatórios</h1>
      </div>

      <form action={updateReportSettings} className="bg-white border border-gray-200 rounded-xl p-6 space-y-6">
        {/* Período padrão */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Período padrão</label>
          <div className="flex gap-4">
            {[{ value: '7d', label: '7 dias' }, { value: '30d', label: '30 dias' }, { value: '90d', label: '90 dias' }].map(p => (
              <label key={p.value} className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                <input
                  type="radio"
                  name="default_period"
                  value={p.value}
                  defaultChecked={defaultPeriod === p.value}
                  className="text-indigo-600"
                />
                {p.label}
              </label>
            ))}
          </div>
        </div>

        {/* Métricas incluídas */}
        <div>
          <p className="text-sm font-medium text-gray-700 mb-2">Métricas incluídas</p>
          <div className="grid grid-cols-2 gap-2">
            {METRICS.map(m => (
              <label key={m.key} className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  name={m.key}
                  value="on"
                  defaultChecked={activeMetrics.includes(m.key)}
                  className="rounded text-indigo-600"
                />
                {m.label}
              </label>
            ))}
          </div>
        </div>

        {/* Provider de IA — read-only aqui */}
        <div>
          <p className="text-sm font-medium text-gray-700 mb-1">Provider de IA para insights</p>
          <p className="text-sm text-gray-500 bg-gray-50 border rounded-md px-3 py-2 capitalize">
            {aiProvider}
            {role === 'admin_master' && (
              <span className="text-xs text-gray-400 ml-2">
                · Altere em{' '}
                <Link href="/configuracoes/integracoes" className="text-indigo-600 hover:underline">
                  Integrações
                </Link>
              </span>
            )}
          </p>
        </div>

        <button
          type="submit"
          className="bg-indigo-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-indigo-700"
        >
          Salvar configurações
        </button>
      </form>
    </div>
  )
}
