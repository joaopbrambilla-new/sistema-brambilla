import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { LeadActivitiesPanel } from '@/components/crm/LeadActivitiesPanel'
import { LeadRemindersPanel } from '@/components/crm/LeadRemindersPanel'
import { LeadConversionPanel } from '@/components/crm/LeadConversionPanel'
import type { AppMetadata } from '@/types/database'

export default async function LeadDetailPage({ params }: { params: { id: string } }) {
  const supabase = await createClient()

  const [
    { data: { user } },
    { data: lead },
    { data: activities },
    { data: reminders },
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from('leads')
      .select('*, pipeline:pipelines(id, name), stage:pipeline_stages(id, name, color)')
      .eq('id', params.id)
      .is('deleted_at', null)
      .single(),
    supabase
      .from('lead_activities')
      .select('*, from_stage:pipeline_stages!from_stage_id(id, name), to_stage:pipeline_stages!to_stage_id(id, name)')
      .eq('lead_id', params.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('lead_reminders')
      .select('*')
      .eq('lead_id', params.id)
      .order('scheduled_at', { ascending: true }),
  ])

  if (!lead) notFound()

  const role = (user?.app_metadata as AppMetadata)?.role
  const canApprove = role === 'admin_master' || role === 'gestor'

  const sourceLabel: Record<string, string> = {
    meta_lead_ads: 'Meta Lead Ads',
    google_ads: 'Google Ads',
    manual: 'Manual',
  }

  return (
    <div className="p-6 max-w-5xl">
      <div className="flex items-center gap-3 mb-6">
        <Link href="/crm" className="text-sm text-gray-500 hover:text-gray-700">← CRM</Link>
        <h1 className="text-xl font-semibold">{lead.name}</h1>
        {lead.stage && (
          <span
            className="text-xs text-white px-2 py-0.5 rounded-full"
            style={{ backgroundColor: (lead.stage as { color: string }).color }}
          >
            {(lead.stage as { name: string }).name}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Lead info */}
        <div className="lg:col-span-1 space-y-4">
          <div className="border rounded-lg p-4">
            <h2 className="text-base font-semibold mb-3">Informações</h2>
            <dl className="space-y-2 text-sm">
              {lead.email && (
                <div><dt className="text-gray-500">Email</dt><dd>{lead.email}</dd></div>
              )}
              {lead.phone && (
                <div><dt className="text-gray-500">Telefone</dt><dd>{lead.phone}</dd></div>
              )}
              {lead.source && (
                <div><dt className="text-gray-500">Origem</dt><dd>{sourceLabel[lead.source] ?? lead.source}</dd></div>
              )}
              <div>
                <dt className="text-gray-500">Status</dt>
                <dd className="capitalize">{lead.conversion_status}</dd>
              </div>
            </dl>
          </div>

          <LeadConversionPanel
            leadId={params.id}
            conversionStatus={lead.conversion_status}
            convertedToClientId={lead.converted_to_client_id}
            canApprove={canApprove}
          />
        </div>

        {/* Activities */}
        <div className="lg:col-span-1 border rounded-lg p-4">
          <LeadActivitiesPanel leadId={params.id} activities={activities ?? []} />
        </div>

        {/* Reminders */}
        <div className="lg:col-span-1 border rounded-lg p-4">
          <LeadRemindersPanel leadId={params.id} phone={lead.phone} reminders={reminders ?? []} />
        </div>
      </div>
    </div>
  )
}
