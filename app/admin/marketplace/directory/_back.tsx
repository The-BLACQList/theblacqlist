import { StatusPill } from '@/components/signed-in/kit/StatusPill'

const STATUS_LABEL: Record<string, string> = { draft: 'Draft', listed: 'Listed', hidden: 'Hidden' }

/** Draft, Listed or Hidden: a pill (432). */
export function DirectoryStatus({ status }: { status: string }) {
  return (
    <StatusPill
      status={status}
      kind={status === 'listed' ? 'done' : 'plain'}
      label={STATUS_LABEL[status]}
    />
  )
}

export function formatRange(low: number, high: number): string {
  const f = (c: number) => `$${(c / 100).toFixed(2)}`
  return low === high ? f(low) : `${f(low)}–${f(high)}`
}
