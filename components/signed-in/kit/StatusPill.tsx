import { Check, Circle, Clock, X } from 'lucide-react'

import { ADMIN_STATUS } from '@/components/admin/adminStatus'

/**
 * Ticket 417, build rules 9 and 35 (T19): status is the only place a status
 * hue shows, in four kinds, each with its own icon and a Title Case word, so
 * colour is never the only signal.
 */
export type StatusKind = 'waiting' | 'done' | 'no' | 'plain'

const KIND: Record<StatusKind, { cls: string; Icon: typeof Clock }> = {
  waiting: {
    cls: 'look-new:border-[#F5EDDA] look-new:bg-[#F5EDDA] look-new:text-[#7A5700]',
    Icon: Clock,
  },
  done: {
    cls: 'look-new:border-[#E3F0E8] look-new:bg-[#E3F0E8] look-new:text-[#11633C]',
    Icon: Check,
  },
  no: { cls: 'look-new:border-[#F7E4E4] look-new:bg-[#F7E4E4] look-new:text-[#9E2A2A]', Icon: X },
  plain: { cls: 'look-new:border-[#ECEBEF] look-new:bg-[#ECEBEF] look-new:text-ink', Icon: Circle },
}

const WAITING = new Set([
  'pending',
  'intake',
  'pending_approval',
  'under_review',
  'new',
  'assigned',
  'triaged',
  'held',
])
const DONE = new Set([
  'approved',
  'published',
  'verified',
  'certified',
  'claimed',
  'resolved',
  'fixed',
  'active',
  'paid',
  'shipped',
  'delivered',
])
const NO = new Set([
  'rejected',
  'removed',
  'declined',
  'failed',
  'refunded',
  'cancelled',
  'canceled',
])

/** Which of the four kinds a stored status value is. Anything unknown is plain. */
export function statusKind(status: string): StatusKind {
  if (WAITING.has(status)) return 'waiting'
  if (DONE.has(status)) return 'done'
  if (NO.has(status)) return 'no'
  return 'plain'
}

/** "under_review" → "Under Review": never a raw value on screen (rule 35). */
export function statusWord(status: string): string {
  return status
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')
}

/**
 * AdminStatusBadge draws this. The plain classes are the badge's look today,
 * from components/admin/adminStatus.ts, and look-new: draws the four kinds. Pass `kind` when a page
 * knows better than the stored value.
 */
export function StatusPill({
  status,
  label,
  kind,
  plain,
}: {
  status: string
  label?: string
  kind?: StatusKind
  /** Today's shape and colours, on the few pages whose chip is not the badge. */
  plain?: string
}) {
  const today = ADMIN_STATUS[status]
  const word = label ?? today?.label ?? statusWord(status)
  const which = kind ?? statusKind(status)
  const { cls, Icon } = KIND[which]
  return (
    <span
      data-kit="status-pill"
      data-kind={which}
      className={`${
        plain ??
        `inline-flex items-center rounded-full border px-2 py-0.5 font-subhead text-xs font-semibold ${
          today?.className ?? 'border-charcoal/15 bg-charcoal/5 text-charcoal-soft'
        }`
      } look-new:inline-flex look-new:h-[26px] look-new:items-center look-new:rounded-full look-new:border look-new:text-xs look-new:shrink-0 look-new:whitespace-nowrap look-new:gap-1.5 look-new:px-2.5 look-new:py-0 ${cls}`}
    >
      <Icon
        className={`hidden size-3 shrink-0 look-new:block ${which === 'plain' ? 'fill-current' : ''}`}
        strokeWidth={2.5}
        aria-hidden="true"
      />
      {word}
    </span>
  )
}
