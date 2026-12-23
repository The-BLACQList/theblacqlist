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
    cls: 'border-[#F5EDDA] bg-[#F5EDDA] text-[#7A5700]',
    Icon: Clock,
  },
  done: {
    cls: 'border-[#E3F0E8] bg-[#E3F0E8] text-[#11633C]',
    Icon: Check,
  },
  no: { cls: 'border-[#F7E4E4] bg-[#F7E4E4] text-[#9E2A2A]', Icon: X },
  plain: { cls: 'border-[#ECEBEF] bg-[#ECEBEF] text-ink', Icon: Circle },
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
 * AdminStatusBadge draws this. Pass `kind` when a page
 * knows better than the stored value.
 */
export function StatusPill({
  status,
  label,
  kind,
  className = '',
}: {
  status: string
  label?: string
  kind?: StatusKind
  /** Where it sits, e.g. self-start. Never its colours. */
  className?: string
}) {
  const word = label ?? ADMIN_STATUS[status] ?? statusWord(status)
  const which = kind ?? statusKind(status)
  const { cls, Icon } = KIND[which]
  return (
    <span
      data-kit="status-pill"
      data-kind={which}
      className={`font-subhead font-semibold inline-flex h-[26px] items-center rounded-full border text-xs shrink-0 whitespace-nowrap gap-1.5 px-2.5 py-0 ${cls} ${className}`.trim()}
    >
      <Icon
        className={`size-3 shrink-0 block ${which === 'plain' ? 'fill-current' : ''}`}
        strokeWidth={2.5}
        aria-hidden="true"
      />
      {word}
    </span>
  )
}
