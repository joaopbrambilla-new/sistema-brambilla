import type { LeadConversionStatus } from '@/types/database'

interface Props {
  leadId: string
  conversionStatus: LeadConversionStatus
  convertedToClientId: string | null
  canApprove?: boolean
}

// Stub — Task 7 will replace this with the real implementation.
export function LeadConversionPanel(_props: Props) {
  return <div />
}
