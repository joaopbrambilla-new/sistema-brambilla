import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import type { AppMetadata } from '@/types/database'

const SOURCE_LABELS: Record<string, string> = {
  meta_lead_ads: 'Meta Lead Ads',
  google_ads: 'Google Ads',
  manual: 'Manual',
}

const CONVERSION_LABELS: Record<string, string> = {
  none: 'Em andamento',
  pending_review: 'Em revisão',
  converted: 'Convertido',
}

const CONVERSION_COLORS: Record<string, string> = {
  none: 'bg-gray-100 text-gray-600',
  pending_review: 'bg-amber-100 text-amber-700',
  converted: 'bg-green-100 text-green-700',
}

export default async function ExternalLeadsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'external') redirect('/dashboard')
  const organizationId = metadata.organization_id
  const clientId = metadata.client_id
  if (!organizationId || !clientId) redirect('/login')

  // Find default pipeline for this client
  const { data: pipeline } = await supabase
    .from('pipelines')
    .select('id')
    .eq('client_id', clientId)
    .eq('is_default', true)
    .single()

  if (!pipeline) {
    return (
      <div className="text-center py-16 text-gray-400">
        <p className="text-sm">Nenhum pipeline configurado.</p>
      </div>
    )
  }

  const [{ data: leads }, { data: stages }] = await Promise.all([
    supabase
      .from('leads')
      .select('id, name, email, phone, source, stage_id, conversion_status, created_at')
      .eq('pipeline_id', pipeline.id)
      .eq('organization_id', organizationId)
      .eq('client_id', clientId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false }),
    supabase
      .from('pipeline_stages')
      .select('id, name, color')
      .eq('pipeline_id', pipeline.id),
  ])

  const stageMap = new Map((stages ?? []).map(s => [s.id, s]))
  const leadList = leads ?? []

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-semibold">Leads</h1>
        <span className="text-sm text-gray-500">{leadList.length} lead{leadList.length !== 1 ? 's' : ''}</span>
      </div>

      {leadList.length === 0 ? (
        <p className="text-sm text-gray-400 py-8">Nenhum lead encontrado.</p>
      ) : (
        <div className="border rounded-lg bg-white overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500 border-b bg-gray-50">
                <th className="px-4 py-3 font-medium">Nome</th>
                <th className="px-4 py-3 font-medium">Estágio</th>
                <th className="px-4 py-3 font-medium">Origem</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Data</th>
              </tr>
            </thead>
            <tbody>
              {leadList.map(lead => {
                const stage = stageMap.get(lead.stage_id)
                const convStatus = lead.conversion_status ?? 'none'
                return (
                  <tr key={lead.id} className="border-b last:border-0 hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-800">{lead.name}</p>
                      {lead.email && (
                        <p className="text-xs text-gray-400">{lead.email}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {stage ? (
                        <span
                          className="text-xs font-medium"
                          style={{ color: stage.color ?? '#6366f1' }}
                        >
                          {stage.name}
                        </span>
                      ) : (
                        <span className="text-xs text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-400">
                      {SOURCE_LABELS[lead.source ?? ''] ?? '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                          CONVERSION_COLORS[convStatus] ?? 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {CONVERSION_LABELS[convStatus] ?? convStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-400">
                      {new Date(lead.created_at).toLocaleDateString('pt-BR')}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-4 text-center">
        <Link href="/pipeline" className="text-sm text-indigo-600 hover:text-indigo-800">
          Ver pipeline →
        </Link>
      </div>
    </div>
  )
}
