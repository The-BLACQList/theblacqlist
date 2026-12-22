'use client'

import { ChevronDown } from 'lucide-react'
import { CITY_CHOICES } from '@/components/map/mapStyle'
import { cn } from '@/lib/utils'

interface Props {
  /** One is in the top row, one in the phone sheet, so each names its own. */
  id: string
  citySlug: string
  onCity: (slug: string) => void
  /** The phone sheet has no room for a border around it. */
  plain?: boolean
  className?: string
}

/**
 * Where the camera is (ticket 438): "Atlanta ⌄" in the top row on a computer,
 * at the right of the card sheet on a phone. Like zoom it moves the map and
 * narrows nothing, so it is not a filter.
 */
export function MapCityPill({ id, citySlug, onCity, plain = false, className }: Props) {
  const known = CITY_CHOICES.some((c) => c.slug === citySlug)
  return (
    <div className={cn('relative shrink-0', className)}>
      <label htmlFor={id} className="sr-only">
        Show on the map
      </label>
      <select
        id={id}
        value={known ? citySlug : ''}
        onChange={(e) => e.target.value && onCity(e.target.value)}
        className={cn(
          'h-11 max-w-[11rem] cursor-pointer appearance-none truncate rounded-full font-subhead text-[15px] font-semibold text-ink [field-sizing:content] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber',
          plain ? 'bg-transparent pl-3 pr-7' : 'border border-[#85838A] bg-white pl-4 pr-9'
        )}
      >
        {!known && <option value="">This City</option>}
        {CITY_CHOICES.map(({ slug, label }) => (
          <option key={slug} value={slug}>
            {label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-ink',
          plain ? 'right-2' : 'right-3.5'
        )}
      />
    </div>
  )
}
