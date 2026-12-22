import { StatusPill } from '@/components/signed-in/kit/StatusPill'

/**
 * Ticket 426: the admin badge is the kit's StatusPill. A status missing from
 * its table shows as a Title Case word, never the raw value (build rule 35).
 */
export function AdminStatusBadge({ status }: { status: string }) {
  return <StatusPill status={status} />
}
