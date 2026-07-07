import { createAdminClient } from '@/lib/supabase/admin'
import type { AuditLog } from '@/types/database'

type AuditEntry = Omit<AuditLog, 'id' | 'created_at'>

// Write an audit log entry via service role — bypasses RLS (no user INSERT policy on audit_logs).
// Call from Server Actions only.
export async function writeAuditLog(entry: AuditEntry): Promise<void> {
  const admin = createAdminClient()
  const { error } = await admin.from('audit_logs').insert(entry)
  if (error) {
    // Audit log failures must not break the main operation — log and continue
    console.error('[audit] failed to write log:', error.message, entry)
  }
}
