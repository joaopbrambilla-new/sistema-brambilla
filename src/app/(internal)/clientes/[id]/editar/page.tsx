import { createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import type { AppMetadata } from '@/types/database'
import ClientForm from '@/components/clientes/ClientForm'
import { updateClient } from '../../actions'

interface Props {
  params: { id: string }
}

export default async function EditarClientePage({ params }: Props) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') redirect('/pipeline')

  const [clientResult, profilesResult] = await Promise.all([
    supabase
      .from('clients')
      .select(
        'id, name, status, media_budget, platforms, has_external_crm, gestor_id, social_media_id, supervisor_id, situacao_operacional, risco_nivel, risco_motivo, forma_pagamento, whatsapp_leads, link_site, verba_google, verba_meta, link_conta_google, link_conta_meta',
      )
      .eq('id', params.id)
      .single(),
    supabase
      .from('profiles')
      .select('id, full_name, role')
      .eq('user_type', 'internal')
      .order('full_name'),
  ])

  if (clientResult.error || !clientResult.data) notFound()
  const client = clientResult.data

  async function handleUpdate(formData: FormData) {
    'use server'
    await updateClient(params.id, formData)
  }

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-6">Editar Cliente</h1>
      <ClientForm
        internalProfiles={profilesResult.data ?? []}
        defaultValues={{
          name: client.name,
          status: client.status,
          media_budget: client.media_budget,
          platforms: client.platforms,
          has_external_crm: client.has_external_crm,
          gestor_id: client.gestor_id,
          social_media_id: client.social_media_id,
          supervisor_id: client.supervisor_id,
          situacao_operacional: client.situacao_operacional,
          risco_nivel: client.risco_nivel,
          risco_motivo: client.risco_motivo,
          forma_pagamento: client.forma_pagamento,
          whatsapp_leads: client.whatsapp_leads,
          link_site: client.link_site,
          verba_google: client.verba_google,
          verba_meta: client.verba_meta,
          link_conta_google: client.link_conta_google,
          link_conta_meta: client.link_conta_meta,
        }}
        action={handleUpdate}
        submitLabel="Salvar Alterações"
      />
    </div>
  )
}
