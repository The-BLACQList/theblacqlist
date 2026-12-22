'use client'

import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { offMapWords, type MapCounts } from '@/lib/map/mapCounts'
import { cn } from '@/lib/utils'

const LINK =
  'pointer-events-auto -my-3 inline-flex min-h-11 items-center font-semibold text-amber underline underline-offset-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber'

/**
 * The line under "671 On the Map" (ticket 438). After one business is opened
 * it is the way back to the view it was picked from; otherwise it says how
 * many matches the map can't draw and where they are. Nothing at zero.
 */
export function MapCountLines({
  counts,
  href,
  onBack,
  className,
}: {
  counts: MapCounts | null
  href: string
  onBack: (() => void) | null
  className?: string
}) {
  if (onBack)
    return (
      <p className={cn('text-[13px]', className)}>
        <button type="button" onClick={onBack} data-map-back="" className={cn(LINK, 'gap-1.5 text-left')}>
          <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
          Back to the Businesses in View
        </button>
      </p>
    )
  if (!counts?.off) return null
  return (
    <p data-off-map="" className={cn('text-[13px] text-charcoal', className)}>
      {offMapWords(counts.off, counts.onMap)}{' '}
      <Link href={href} className={LINK}>
        {counts.off === 1 ? 'See It in the List' : 'See Them in the List'}
      </Link>
    </p>
  )
}
