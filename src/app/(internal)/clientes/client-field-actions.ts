'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { writeAuditLog } from '@/lib/audit'
import type { AppMetadata, UserRole, ClientSituacaoOperacional, ClientRiscoNivel, ClientFormaPagamento } from '@/types/database'

const ROLE_CAN_EDIT: UserRole[] = ['admin_master', 'gestor']

export interface ClientFieldUpdate {
  situacao_operacional?: ClientSituacaoOperacional
  risco_nivel?: ClientRiscoNivel | null
  risco_motivo?: string | null
  forma_pagamento?: ClientFormaPagamento | null
  platforms?: string[] | null
  verba_google?: number | null
  verba_meta?: number | null
}

export async function updateClientFields(clientId: string, fields: ClientFieldUpdate) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')
  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') throw new Error('Acesso negado')
  if (!ROLE_CAN_EDIT.includes(metadata.role as UserRole)) throw new Error('Acesso negado: apenas admin_master e gestor podem editar campos do cliente')

  const { data, error } = await supabase
    .from('clients')
    .update(fields)
    .eq('id', clientId)
    .eq('organization_id', metadata.organization_id)
    .select('id')
    .single()
  if (error || !data) throw new Error('Cliente não encontrado ou sem permissão')

  await writeAuditLog({
    organization_id: metadata.organization_id,
    actor_id: user.id,
    action: 'update',
    table_name: 'clients',
    record_id: clientId,
    diff: fields as Record<string, unknown>,
  })

  revalidatePath('/clientes')
}
