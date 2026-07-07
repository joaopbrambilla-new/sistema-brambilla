'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { writeAuditLog } from '@/lib/audit'
import type { UserRole, AppMetadata } from '@/types/database'

const VALID_ROLES: UserRole[] = ['admin_master', 'gestor', 'sdr', 'designer', 'editor']

// Validates that the calling user is an authenticated admin_master.
// Throws if not — Server Actions that call this are admin-only.
async function getActorContext() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Não autenticado')

  const metadata = user.app_metadata as AppMetadata
  if (metadata.user_type !== 'internal' || metadata.role !== 'admin_master') {
    throw new Error('Acesso negado')
  }

  return {
    actorId: user.id,
    organizationId: metadata.organization_id,
  }
}

// Invite a new internal team member.
// Creates the auth user (sends invite email), sets app_metadata, creates profile row.
export async function inviteUser(formData: FormData) {
  const email = formData.get('email') as string
  const role = formData.get('role') as UserRole
  const fullName = (formData.get('full_name') as string) || null

  if (!email || !role) throw new Error('Email e papel são obrigatórios')
  if (!VALID_ROLES.includes(role)) throw new Error('Papel inválido')

  const { actorId, organizationId } = await getActorContext()
  const admin = createAdminClient()

  // Send invite email via Supabase Auth
  const { data: inviteData, error: inviteError } =
    await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback`,
    })
  if (inviteError) throw new Error(inviteError.message)

  const userId = inviteData.user.id

  // Set app_metadata and create profile. If profile insert fails, delete the auth user
  // to avoid an orphaned invite (auth user without a profiles row).
  try {
    await admin.auth.admin.updateUserById(userId, {
      app_metadata: {
        user_type: 'internal',
        organization_id: organizationId,
        role,
      },
    })

    const { error: profileError } = await admin.from('profiles').insert({
      id: userId,
      organization_id: organizationId,
      user_type: 'internal',
      role,
      full_name: fullName,
    })
    if (profileError) throw new Error(profileError.message)
  } catch (err) {
    // Roll back: delete the auth user so the invite does not leave an orphan
    await admin.auth.admin.deleteUser(userId)
    throw err
  }

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'insert',
    table_name: 'profiles',
    record_id: userId,
    diff: { email, role, full_name: fullName },
  })

  revalidatePath('/admin')
}

// Change an internal user's role and invalidate their current session.
// The user is forced to re-login so their JWT reflects the new role.
export async function updateUserRole(userId: string, newRole: UserRole) {
  const { actorId, organizationId } = await getActorContext()
  const admin = createAdminClient()

  // Capture current role for audit diff; also verifies target belongs to same org
  const { data: currentProfile } = await admin
    .from('profiles')
    .select('role, organization_id')
    .eq('id', userId)
    .single()
  if (!currentProfile || currentProfile.organization_id !== organizationId) {
    throw new Error('Usuário não encontrado nesta organização')
  }

  // Spread existing app_metadata before updating — prevents silently dropping future keys
  // (e.g. client_id added in Module 2 for external users)
  const { data: authUser } = await admin.auth.admin.getUserById(userId)
  const existingMeta = authUser.user?.app_metadata ?? {}
  const { error: metaError } = await admin.auth.admin.updateUserById(userId, {
    app_metadata: { ...existingMeta, role: newRole },
  })
  if (metaError) throw new Error(metaError.message)

  // Update profile row
  const { error: profileUpdateError } = await admin
    .from('profiles')
    .update({ role: newRole })
    .eq('id', userId)
  if (profileUpdateError) throw new Error(profileUpdateError.message)

  // Invalidate all active sessions — forces re-login with new token (R1)
  const { error: signOutError } = await admin.auth.admin.signOut(userId, 'global')
  if (signOutError) throw new Error(signOutError.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'update',
    table_name: 'profiles',
    record_id: userId,
    diff: { role: { from: currentProfile?.role, to: newRole } },
  })

  revalidatePath('/admin')
}

// Delete an internal user permanently.
// auth.admin.deleteUser removes the auth.users row → CASCADE deletes profiles row.
export async function deleteUser(userId: string) {
  const { actorId, organizationId } = await getActorContext()
  if (userId === actorId) throw new Error('Não é possível excluir a própria conta')
  const admin = createAdminClient()

  // Capture profile before deletion; also verifies target belongs to same org
  const { data: profile } = await admin
    .from('profiles')
    .select('role, full_name, organization_id')
    .eq('id', userId)
    .single()
  if (!profile || profile.organization_id !== organizationId) {
    throw new Error('Usuário não encontrado nesta organização')
  }

  // Delete auth user — ON DELETE CASCADE removes the profiles row
  const { error } = await admin.auth.admin.deleteUser(userId)
  if (error) throw new Error(error.message)

  await writeAuditLog({
    organization_id: organizationId,
    actor_id: actorId,
    action: 'delete',
    table_name: 'profiles',
    record_id: userId,
    diff: { deleted: profile },
  })

  revalidatePath('/admin')
}
