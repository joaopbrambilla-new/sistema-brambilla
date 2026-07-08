import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import type { AppMetadata } from '@/types/database'

const SOURCE_LABELS: Record<string, string> = {
  meta_lead_ads: 'Meta Lead Ads',
  google_ads: 'Google Ads',
  manual: 'Manual',
}

export default async function ExternalPipelinePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const metadata = user.app_metadata as AppMetadata
  const organizationId = metadata.organization_id
  const clientId = metadata.client_id
  if (!organizationId || !clientId) redirect('/login')

  // Find the default pipeline for this client
  const { data: pipeline } = await supabase
    .from('pipelines')
    .select('id, name')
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

  const [{ data: stages }, { data: leads }] = await Promise.all([
    supabase
      .from('pipeline_stages')
      .select('id, name, position, color')
      .eq('pipeline_id', pipeline.id)
      .order('position', { ascending: true }),
    supabase
      .from('leads')
      .select('id, name, source, stage_id, created_at')
      .eq('pipeline_id', pipeline.id)
      .eq('organization_id', organizationId)
      .eq('client_id', clientId)
      .is('deleted_at', null)
      .neq('conversion_status', 'converted')
      .order('created_at', { ascending: false }),
  ])

  const stageList = stages ?? []
  const leadList = leads ?? []

  return (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <h1 className="text-xl font-semibold">Pipeline</h1>
        <span className="text-sm text-gray-500">{pipeline.name}</span>
      </div>

      {stageList.length === 0 ? (
        <p className="text-sm text-gray-400">Nenhum estágio configurado.</p>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {stageList.map(stage => {
            const stageLeads = leadList.filter(l => l.stage_id === stage.id)
            return (
              <div key={stage.id} className="flex-shrink-0 w-64">
                <div className="flex items-center justify-between mb-2 px-1">
                  <span
                    className="text-sm font-medium"
                    style={{ color: stage.color ?? '#6366f1' }}
                  >
                    {stage.name}
                  </span>
                  <span className="text-xs text-gray-400">{stageLeads.length}</span>
                </div>
                <div className="space-y-2">
                  {stageLeads.map(lead => (
                    <Link
                      key={lead.id}
                      href="/leads"
                      className="block p-3 border rounded-lg bg-white hover:border-indigo-200 hover:shadow-sm transition-all"
                    >
                      <p className="text-sm font-medium text-gray-800 truncate">{lead.name}</p>
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-xs text-gray-400">
                          {SOURCE_LABELS[lead.source ?? ''] ?? '—'}
                        </span>
                        <span className="text-xs text-gray-400">
                          {new Date(lead.created_at).toLocaleDateString('pt-BR')}
                        </span>
                      </div>
                    </Link>
                  ))}
                  {stageLeads.length === 0 && (
                    <p className="text-xs text-gray-400 px-1 py-2">Nenhum lead</p>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
