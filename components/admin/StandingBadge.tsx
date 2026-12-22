import { StatusPill } from '@/components/signed-in/kit/StatusPill'

// Ticket 303. Account standing pill for the admin users pages.
const STANDING = {
  banned: { label: 'Banned', kind: 'no', tone: 'bg-red-50 text-red-700 border-red-200' },
  restricted: {
    label: 'Restricted',
    kind: 'no',
    tone: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  good: {
    label: 'Good Standing',
    kind: 'done',
    tone: 'bg-green-50 text-green-700 border-green-200',
  },
} as const

export function StandingBadge({ status }: { status: 'restricted' | 'banned' | null }) {
  const { label, kind, tone } = STANDING[status ?? 'good']
  return (
    <StatusPill
      status={status ?? 'good'}
      label={label}
      kind={kind}
      plain={`inline-flex items-center px-2 py-0.5 rounded-full border text-xs font-semibold font-subhead ${tone}`}
    />
  )
}
