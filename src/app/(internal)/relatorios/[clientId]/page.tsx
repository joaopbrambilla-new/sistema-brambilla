import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { fetchGoogleAdsMetrics } from '@/lib/ads/google'
import { fetchMetaMetrics } from '@/lib/ads/meta'
import type { AppMetadata, AdIntegrationWithTokens } from '@/types/database'
import type { AdsReport } from '@/lib/ads/google'

const VALID_PERIODS = ['7d', '30d', '90d'] as const
type Period = typeof VALID_PERIODS[number]

const PERIOD_LABELS: Record<Period, string> = {
  '7d': 'Últimos 7 dias',
  '30d': 'Últimos 30 dias',
  '90d': 'Últimos 90 dias',
}

interface Props {
  params: { clientId: string }
  searchParams: { period?: string }
}

function MetricsTable({ report }: { report: AdsReport }) {
  return (
    <div className="border rounded-lg bg-white overflow-hidden">
      <div className="px-4 py-3 border-b flex items-center gap-2">
        <span className="text-sm font-medium text-gray-700">
          {report.platform === 'google_ads' ? 'Google Ads' : 'Meta Ads'}
        </span>
        <span className="text-xs text-gray-400">conta {report.accountId}</span>
      </div>

      {/* Totals */}
      <div className="grid grid-cols-4 gap-4 p-4 border-b bg-gray-50">
        {[
          { label: 'Impressões', value: report.totals.impressions.toLocaleString('pt-BR') },
          { label: 'Cliques', value: report.totals.clicks.toLocaleString('pt-BR') },
          { label: 'Investimento', value: `R$ ${report.totals.spend.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` },
          { label: 'Conversões', value: report.totals.conversions.toLocaleString('pt-BR') },
        ].map(({ label, value }) => (
          <div key={label}>
            <p className="text-xs text-gray-500">{label}</p>
            <p className="text-base font-semibold text-gray-800">{value}</p>
          </div>
        ))}
      </div>

      {/* Campaigns table */}
      {report.rows.length > 0 ? (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-gray-500 border-b">
              <th className="px-4 py-2 font-medium">Campanha</th>
              <th className="px-4 py-2 font-medium text-right">Impressões</th>
              <th className="px-4 py-2 font-medium text-right">Cliques</th>
              <th className="px-4 py-2 font-medium text-right">CTR</th>
              <th className="px-4 py-2 font-medium text-right">CPC</th>
              <th className="px-4 py-2 font-medium text-right">Investimento</th>
              <th className="px-4 py-2 font-medium text-right">Conversões</th>
            </tr>
          </thead>
          <tbody>
            {report.rows.map(row => (
              <tr key={row.campaignId} className="border-b last:border-0 hover:bg-gray-50">
                <td className="px-4 py-2 text-gray-700">{row.campaignName}</td>
                <td className="px-4 py-2 text-right text-gray-600">{row.impressions.toLocaleString('pt-BR')}</td>
                <td className="px-4 py-2 text-right text-gray-600">{row.clicks.toLocaleString('pt-BR')}</td>
                <td className="px-4 py-2 text-right text-gray-600">{row.ctr.toFixed(2)}%</td>
                <td className="px-4 py-2 text-right text-gray-600">R$ {row.cpc.toFixed(2)}</td>
                <td className="px-4 py-2 text-right text-gray-600">R$ {row.spend.toFixed(2)}</td>
                <td className="px-4 py-2 text-right text-gray-600">{row.conversions}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="px-4 py-6 text-sm text-gray-400">Nenhuma campanha no período.</p>
      )}
    </div>
  )
}

export default async function RelatorioClientePage({ params, searchParams }: Props) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') redirect('/login')
  const organizationId = metadata.organization_id

  const rawPeriod = searchParams.period
  const period: Period = VALID_PERIODS.includes(rawPeriod as Period)
    ? (rawPeriod as Period)
    : '30d'

  const [{ data: client }, { data: integrations }] = await Promise.all([
    supabase
      .from('clients')
      .select('id, name')
      .eq('id', params.clientId)
      .eq('organization_id', organizationId)
      .is('deleted_at', null)
      .single(),
    supabase
      .from('ad_integrations')
      .select('id, platform, account_id, token_expires_at, access_token_encrypted, refresh_token_encrypted')
      .eq('client_id', params.clientId)
      .eq('organization_id', organizationId),
  ])

  if (!client) notFound()

  const allIntegrations = (integrations ?? []) as unknown as AdIntegrationWithTokens[]
  const googleIntegration = allIntegrations.find(i => i.platform === 'google_ads')
  const metaIntegration = allIntegrations.find(i => i.platform === 'meta')

  const reports: AdsReport[] = []
  const errors: { platform: string; message: string }[] = []

  await Promise.all([
    googleIntegration
      ? fetchGoogleAdsMetrics(googleIntegration, period)
          .then(r => reports.push(r))
          .catch(e => errors.push({ platform: 'Google Ads', message: (e as Error).message }))
      : Promise.resolve(),
    metaIntegration
      ? fetchMetaMetrics(metaIntegration, period)
          .then(r => reports.push(r))
          .catch(e => errors.push({ platform: 'Meta Ads', message: (e as Error).message }))
      : Promise.resolve(),
  ])

  return (
    <div className="p-6 max-w-5xl">
      <Link href="/relatorios" className="text-sm text-gray-500 hover:text-gray-700">
        ← Relatórios
      </Link>
      <div className="flex items-center justify-between mt-4 mb-6">
        <h1 className="text-xl font-semibold">{client.name}</h1>
        {/* Period filter */}
        <div className="flex gap-1">
          {VALID_PERIODS.map(p => (
            <a
              key={p}
              href={`/relatorios/${params.clientId}?period=${p}`}
              className={`text-xs px-3 py-1.5 rounded border ${
                period === p
                  ? 'bg-gray-900 text-white border-gray-900'
                  : 'text-gray-600 border-gray-200 hover:border-gray-400'
              }`}
            >
              {PERIOD_LABELS[p]}
            </a>
          ))}
        </div>
      </div>

      {errors.map(e => (
        <div key={e.platform} className="mb-4 p-3 rounded bg-red-50 border border-red-200">
          <p className="text-sm text-red-700">
            <strong>{e.platform}:</strong> {e.message}
          </p>
        </div>
      ))}

      {reports.length === 0 && errors.length === 0 && (
        <p className="text-sm text-gray-500 py-8">
          Nenhuma integração de Ads conectada para este cliente.{' '}
          <Link href={`/clientes/${params.clientId}`} className="text-indigo-600 hover:underline">
            Conectar na ficha do cliente
          </Link>
        </p>
      )}

      <div className="space-y-6">
        {reports.map(report => (
          <MetricsTable key={report.platform} report={report} />
        ))}
      </div>
    </div>
  )
}
