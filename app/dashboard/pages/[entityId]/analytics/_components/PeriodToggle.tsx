'use client'

import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { DEFAULT_PERIOD, type PeriodKey } from '@/lib/analytics/periods'
import { FOCUS_RING } from '@/components/account/refresh/look'

interface Props {
  period: PeriodKey
  /** The ranges this page's plan includes (lib/analytics/periods.ts). */
  options: { key: PeriodKey; label: string }[]
  /**
   * Ticket 424: the new look (FEATURE_SIGNED_IN_REFRESH). 44px chips in Title
   * Case, the chosen one in ink, no gold. The names still contain "7 days".
   */
  fresh?: boolean
}

function titleCase(label: string): string {
  return label.replace(/\b[a-z]/g, (c) => c.toUpperCase())
}

export function PeriodToggle({ period, options, fresh = false }: Props) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  function setPeriod(p: PeriodKey) {
    const params = new URLSearchParams(searchParams.toString())
    if (p === DEFAULT_PERIOD) {
      params.delete('period')
    } else {
      params.set('period', p)
    }
    const query = params.toString()
    router.replace(query ? `${pathname}?${query}` : pathname)
  }

  if (fresh) {
    return (
      <div role="group" aria-label="Date range" className="flex flex-wrap gap-2">
        {options.map((p) => {
          const on = period === p.key
          return (
            <button
              key={p.key}
              type="button"
              aria-pressed={on}
              onClick={() => setPeriod(p.key)}
              className={`inline-flex min-h-11 items-center justify-center rounded-full border px-4 font-subhead text-base font-semibold transition-colors ${FOCUS_RING} ${
                on
                  ? 'border-ground bg-ground text-white'
                  : 'border-[#85838A] bg-white text-ink hover:border-ink'
              }`}
            >
              {titleCase(p.label)}
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <div
      role="group"
      aria-label="Date range"
      className="inline-flex flex-wrap rounded-lg border border-charcoal/10 bg-[#f9f9fb] p-0.5 gap-0.5"
    >
      {options.map((p) => (
        <button
          key={p.key}
          type="button"
          aria-pressed={period === p.key}
          onClick={() => setPeriod(p.key)}
          className={`px-3 py-1 rounded-md font-subhead text-xs font-semibold transition-colors ${
            period === p.key
              ? 'bg-amber-gold text-brand-black shadow-sm'
              : 'text-charcoal-soft hover:text-brand-black'
          }`}
        >
          {p.label}
        </button>
      ))}
    </div>
  )
}
