'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { writeAuditLog } from '@/lib/audit'
import type { AppMetadata } from '@/types/database'

export async function addAnotacao(clientId: string, texto: string) {
  const trimmed = texto.trim()
  if (!trimmed) throw new Error('A anotação não pode estar vazia')

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')

  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') throw new Error('Acesso negado')

  const { data, error } = await supabase
    .from('cliente_anotacoes')
    .insert({
      organization_id: metadata.organization_id,
      client_id: clientId,
      autor_id: user.id,
      texto: trimmed,
    })
    .select('id')
    .single()
  if (error || !data) throw new Error('Erro ao salvar anotação')

  await writeAuditLog({
    organization_id: metadata.organization_id,
    actor_id: user.id,
    action: 'insert',
    table_name: 'cliente_anotacoes',
    record_id: data.id,
    diff: { client_id: clientId },
  })

  revalidatePath(`/clientes/${clientId}`)
}
