import { createClient } from '@supabase/supabase-js'

// Service-role client — bypasses RLS by design.
// Import ONLY in Server Actions and API route handlers.
// NEVER import in client components or pages that run in the browser.
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: { autoRefreshToken: false, persistSession: false },
    }
  )
}
