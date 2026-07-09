'use server'

import { revalidatePath } from 'next/cache'
import { createClient as createSupabaseClient } from '@/lib/supabase/server'
import { writeAuditLog } from '@/lib/audit'
import type { AppMetadata, UserRole } from '@/types/database'

const ALLOWED_ROLES: UserRole[] = ['admin_master', 'gestor']
const VALID_PERIODS = ['7d', '30d', '90d']
const VALID_METRICS = ['impressoes', 'cliques', 'ctr', 'cpc', 'cpm', 'conversoes', 'investimento']

export async function updateReportSettings(formData: FormData) {
  const supabase = await createSupabaseClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')

  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') throw new Error('Acesso negado')
  if (!ALLOWED_ROLES.includes(metadata.role as UserRole)) throw new Error('Acesso negado')

  const period = formData.get('default_period') as string
  if (!VALID_PERIODS.includes(period)) throw new Error('Período inválido')

  const metrics = VALID_METRICS.filter(m => formData.get(m) === 'on')

  const { data: org, error: fetchError } = await supabase
    .from('organizations')
    .select('settings')
    .eq('id', metadata.organization_id)
    .single()
  if (fetchError || !org) throw new Error('Organização não encontrada')

  const settings = (org.settings as Record<string, unknown>) ?? {}
  const newSettings = {
    ...settings,
    reports: { default_period: period, metrics },
  }

  const { error } = await supabase
    .from('organizations')
    .update({ settings: newSettings })
    .eq('id', metadata.organization_id)
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: metadata.organization_id,
    actor_id: user.id,
    action: 'update',
    table_name: 'organizations',
    record_id: metadata.organization_id,
    diff: { reports: { default_period: period, metrics } },
  })

  revalidatePath('/configuracoes/relatorios')
}
