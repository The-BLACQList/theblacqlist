import { StatusPill } from '@/components/signed-in/kit/StatusPill'

/**
 * Ticket 426: the admin badge is the kit's StatusPill. While
 * FEATURE_SIGNED_IN_REFRESH is off it draws the same badge as before, from
 * components/admin/adminStatus.ts. A status missing from that table now shows
 * as a Title Case word, never the raw value (build rule 35).
 */
export function AdminStatusBadge({ status }: { status: string }) {
  return <StatusPill status={status} />
}
