'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { encrypt, decrypt } from '@/lib/crypto'
import { writeAuditLog } from '@/lib/audit'
import type { AppMetadata } from '@/types/database'

async function getInternalContext() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')

  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal') throw new Error('Acesso negado')

  return {
    supabase,
    actorId: user.id,
    organizationId: metadata.organization_id,
  }
}

export async function createCredential(clientId: string, formData: FormData) {
  const { supabase, actorId, organizationId } = await getInternalContext()

  const label = (formData.get('label') as string)?.trim()
  if (!label) throw new Error('Rótulo é obrigatório')

  const rawPassword = formData.get('password') as string
  const passwordEncrypted = rawPassword ? encrypt(rawPassword) : null

  const { data, error } = await supabase
    .from('client_credentials')
    .insert({
      organization_id: organizationId,
      client_id: clientId,
      label,
      username: (formData.get('username') as string) || null,
      password_encrypted: passwordEncrypted,
      notes: (formData.get('notes') as string) || null,
    })
    .select('id')
    .single()
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'insert',
    table_name: 'client_credentials',
    record_id: data.id,
    diff: { client_id: clientId, label },
  })

  revalidatePath(`/clientes/${clientId}`)
}

export async function updateCredential(
  credentialId: string,
  clientId: string,
  formData: FormData,
) {
  const { supabase, actorId, organizationId } = await getInternalContext()

  const label = (formData.get('label') as string)?.trim()
  if (!label) throw new Error('Rótulo é obrigatório')

  const rawPassword = formData.get('password') as string
  const update: Record<string, unknown> = {
    label,
    username: (formData.get('username') as string) || null,
    notes: (formData.get('notes') as string) || null,
  }

  if (rawPassword) {
    update.password_encrypted = encrypt(rawPassword)
  }

  const { error } = await supabase
    .from('client_credentials')
    .update(update)
    .eq('id', credentialId)
    .eq('organization_id', organizationId)
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'update',
    table_name: 'client_credentials',
    record_id: credentialId,
    diff: { client_id: clientId, label },
  })

  revalidatePath(`/clientes/${clientId}`)
}

export async function deleteCredential(credentialId: string, clientId: string) {
  const { supabase, actorId, organizationId } = await getInternalContext()

  const { error } = await supabase
    .from('client_credentials')
    .delete()
    .eq('id', credentialId)
    .eq('organization_id', organizationId)
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'delete',
    table_name: 'client_credentials',
    record_id: credentialId,
    diff: { client_id: clientId },
  })

  revalidatePath(`/clientes/${clientId}`)
}

// Decrypts and returns the plaintext password. Uses admin client to explicitly
// select password_encrypted — which is omitted from all other queries by convention.
export async function revealPassword(credentialId: string, clientId: string): Promise<string> {
  const { organizationId } = await getInternalContext()

  const admin = createAdminClient()
  const { data, error } = await admin
    .from('client_credentials')
    .select('password_encrypted, organization_id')
    .eq('id', credentialId)
    .eq('client_id', clientId)
    .single()

  if (error || !data) throw new Error('Credencial não encontrada')
  if (data.organization_id !== organizationId) throw new Error('Acesso negado')
  if (!data.password_encrypted) return ''

  return decrypt(data.password_encrypted)
}
