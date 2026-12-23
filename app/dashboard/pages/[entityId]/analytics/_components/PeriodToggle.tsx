'use client'

import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { DEFAULT_PERIOD, type PeriodKey } from '@/lib/analytics/periods'
import { FOCUS_RING } from '@/components/account/refresh/look'

interface Props {
  period: PeriodKey
  /** The ranges this page's plan includes (lib/analytics/periods.ts). */
  options: { key: PeriodKey; label: string }[]
}

function titleCase(label: string): string {
  return label.replace(/\b[a-z]/g, (c) => c.toUpperCase())
}

export function PeriodToggle({ period, options }: Props) {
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
