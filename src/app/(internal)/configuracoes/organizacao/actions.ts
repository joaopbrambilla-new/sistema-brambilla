'use server'

import { revalidatePath } from 'next/cache'
import { createClient as createSupabaseClient } from '@/lib/supabase/server'
import { writeAuditLog } from '@/lib/audit'
import type { AppMetadata, UserRole } from '@/types/database'

export async function updateOrganizationName(formData: FormData) {
  const supabase = await createSupabaseClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')

  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') throw new Error('Acesso negado')
  if ((metadata.role as UserRole) !== 'admin_master') throw new Error('Acesso negado: apenas admin_master')

  const name = (formData.get('name') as string)?.trim()
  if (!name) throw new Error('Nome é obrigatório')

  const { error } = await supabase
    .from('organizations')
    .update({ name })
    .eq('id', metadata.organization_id)
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: metadata.organization_id,
    actor_id: user.id,
    action: 'update',
    table_name: 'organizations',
    record_id: metadata.organization_id,
    diff: { name },
  })

  revalidatePath('/configuracoes/organizacao')
  revalidatePath('/configuracoes')
}
