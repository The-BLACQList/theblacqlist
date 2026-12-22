import Link from 'next/link'
import type { OffMapCount } from '@/lib/map/offMap'
import { cn } from '@/lib/utils'

const count = (n: number) => n.toLocaleString('en-US')

/**
 * "34 on the Map · 8 Not on the Map · See in List" (ticket 349): the search's
 * results with no pin are counted, and the list holds them all. Text only, so
 * the pins stay calm.
 */
export function OffMapLine({
  offMap,
  href,
  className,
  refresh = false,
}: {
  offMap: OffMapCount
  href: string
  className?: string
  /** Discover refresh (ticket 434): the link is underlined. */
  refresh?: boolean
}) {
  return (
    <p data-off-map="" className={cn('text-[12.5px] text-charcoal', className)}>
      {count(offMap.onMap)} on the Map · {count(offMap.off)} Not on the Map ·{' '}
      <Link
        href={href}
        className={`-my-3 inline-flex min-h-11 items-center font-semibold text-amber underline-offset-2 ${refresh ? 'underline' : 'hover:underline'} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber`}
      >
        See in List
      </Link>
    </p>
  )
}
