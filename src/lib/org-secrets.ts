import { createAdminClient } from '@/lib/supabase/admin'
import { decrypt } from '@/lib/crypto'

export type OrgSecretKey =
  | 'gemini_api_key'
  | 'openai_api_key'
  | 'google_ads_client_id'
  | 'google_ads_client_secret'
  | 'meta_app_id'
  | 'meta_app_secret'

// Reads an org-scoped secret from org_secrets, decrypting on demand.
// Falls back to the given env var if the org has not configured the secret.
// Returns null if neither source has a value.
export async function getOrgSecret(
  organizationId: string,
  key: OrgSecretKey,
  envFallback?: string,
): Promise<string | null> {
  const admin = createAdminClient()
  const { data } = await admin
    .from('org_secrets')
    .select('value_encrypted')
    .eq('organization_id', organizationId)
    .eq('key', key)
    .maybeSingle()

  if (data?.value_encrypted) {
    try {
      return decrypt(data.value_encrypted)
    } catch {
      // Fall through to env fallback on decrypt failure
    }
  }
  return envFallback ?? null
}

export async function getAiProvider(organizationId: string): Promise<'gemini' | 'openai'> {
  const admin = createAdminClient()
  const { data } = await admin
    .from('organizations')
    .select('settings')
    .eq('id', organizationId)
    .maybeSingle()

  const settings = (data?.settings as Record<string, unknown> | null) ?? {}
  const provider = settings.ai_provider
  return provider === 'openai' ? 'openai' : 'gemini'
}
