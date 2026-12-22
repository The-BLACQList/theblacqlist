import { StatusPill } from '@/components/signed-in/kit/StatusPill'

// Ticket 303. Account standing pill for the admin users pages.
const STANDING = {
  banned: { label: 'Banned', kind: 'no' },
  restricted: { label: 'Restricted', kind: 'no' },
  good: { label: 'Good Standing', kind: 'done' },
} as const

export function StandingBadge({ status }: { status: 'restricted' | 'banned' | null }) {
  const { label, kind } = STANDING[status ?? 'good']
  return <StatusPill status={status ?? 'good'} label={label} kind={kind} />
}
