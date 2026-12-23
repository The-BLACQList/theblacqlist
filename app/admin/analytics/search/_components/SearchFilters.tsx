'use client'

import { useRouter, useSearchParams, usePathname } from 'next/navigation'

interface City {
  slug: string
  name: string
}

interface Props {
  cities: City[]
  period: string
  city: string
}

const PERIOD_OPTIONS = [
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
]

export function SearchFilters({ cities, period, city }: Props) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  function setParam(key: string, value: string | null) {
    const params = new URLSearchParams(searchParams.toString())
    if (!value || (key === 'period' && value === '30d') || (key === 'city' && !value)) {
      params.delete(key)
    } else {
      params.set(key, value)
    }
    const query = params.toString()
    router.replace(query ? `${pathname}?${query}` : pathname)
  }

  const hasNonDefault = period !== '30d' || !!city

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex flex-col gap-1">
        <label htmlFor="period-select" className="font-subhead text-sm font-medium text-ink">
          Period
        </label>
        <select
          id="period-select"
          value={period}
          onChange={(e) => setParam('period', e.target.value)}
          className="px-3 rounded-lg border h-auto min-h-11 border-[#85838A] text-base bg-white font-body text-brand-black focus:outline-none focus:ring-2 focus:ring-amber-gold/40"
        >
          {PERIOD_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="city-select" className="font-subhead text-sm font-medium text-ink">
          City
        </label>
        <select
          id="city-select"
          value={city}
          onChange={(e) => setParam('city', e.target.value || null)}
          className="px-3 rounded-lg border h-auto min-h-11 border-[#85838A] text-base bg-white font-body text-brand-black focus:outline-none focus:ring-2 focus:ring-amber-gold/40"
        >
          <option value="">All Cities</option>
          {cities.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {hasNonDefault && (
        <button
          onClick={() => router.replace(pathname)}
          className="mt-5 font-body hover:text-brand-black underline underline-offset-2 transition-colors min-h-11 text-sm font-semibold text-amber"
        >
          Clear Filters
        </button>
      )}
    </div>
  )
}
