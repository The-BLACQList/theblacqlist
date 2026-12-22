import { StatusPill } from '@/components/signed-in/kit/StatusPill'

const STATUS_LABEL: Record<string, string> = { draft: 'Draft', listed: 'Listed', hidden: 'Hidden' }

/** Draft, Listed or Hidden: a word today, a pill in the new look (432). */
export function DirectoryStatus({ status, plain = '' }: { status: string; plain?: string }) {
  return (
    <StatusPill
      status={status}
      kind={status === 'listed' ? 'done' : 'plain'}
      label={STATUS_LABEL[status]}
      plain={`font-body text-charcoal ${plain}`}
    />
  )
}

export function formatRange(low: number, high: number): string {
  const f = (c: number) => `$${(c / 100).toFixed(2)}`
  return low === high ? f(low) : `${f(low)}–${f(high)}`
}
