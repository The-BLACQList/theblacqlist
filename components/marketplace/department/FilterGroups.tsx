'use client'

// Ticket 216: the three filter groups, in the sidebar at 1024px and up and in
// the Filters sheet below that. Each option is a checkbox with its count; a
// change applies at once. `idPrefix` keeps the sidebar's ids apart from the
// sheet's, since both can be in the page together.

import { Loader2 } from 'lucide-react'

import type { ProductDepartment } from '@/lib/marketplace/departments'
import {
  departmentTypes,
  GET_OPTIONS,
  PRICE_BANDS,
  type DeptFilters,
  type FilterGroup,
} from '@/lib/marketplace/departmentFilters'
import { cn } from '@/lib/utils'

import { FILTER_COPY, NEAR_COPY } from './copy'

export type NearState = 'idle' | 'locating' | 'denied' | 'unavailable' | 'unsupported'

export interface FilterGroupsProps {
  idPrefix: string
  department: ProductDepartment
  filters: DeptFilters
  counts: Record<FilterGroup, Record<string, number>>
  /** False while My Stores loads, or when the shopper has none picked. */
  storesKnown: boolean
  near: NearState
  onToggle: (group: FilterGroup, value: string) => void
}

interface Option {
  value: string
  label: string
  count: number | null
  busy?: boolean
}

function Group({
  idPrefix,
  group,
  legend,
  options,
  checked,
  onToggle,
  children,
}: {
  idPrefix: string
  group: FilterGroup
  legend: string
  options: Option[]
  checked: readonly string[]
  onToggle: (group: FilterGroup, value: string) => void
  children?: React.ReactNode
}) {
  return (
    <fieldset className="border-t border-charcoal/10 pt-4 first:border-t-0 first:pt-0">
      <legend className="mb-1 font-subhead text-sm font-semibold text-brand-black">{legend}</legend>
      <ul className="flex flex-col">
        {options.map((o) => {
          const id = `${idPrefix}-${group}-${o.value}`
          return (
            <li key={o.value}>
              <label
                htmlFor={id}
                className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg px-1 font-body text-sm text-brand-black hover:bg-[#f5f5f7]"
              >
                <input
                  id={id}
                  type="checkbox"
                  name={group}
                  value={o.value}
                  checked={checked.includes(o.value)}
                  onChange={() => onToggle(group, o.value)}
                  aria-busy={o.busy || undefined}
                  className="size-5 shrink-0 accent-amber-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
                />
                <span className="min-w-0 flex-1">{o.label}</span>
                {o.busy ? (
                  <Loader2 className="size-4 animate-spin text-charcoal-soft" aria-label={NEAR_COPY.locating} />
                ) : (
                  o.count !== null && (
                    <span className="font-body text-xs tabular-nums text-charcoal-soft">{o.count}</span>
                  )
                )}
              </label>
            </li>
          )
        })}
      </ul>
      {children}
    </fieldset>
  )
}

export function FilterGroups({ idPrefix, department, filters, counts, storesKnown, near, onToggle }: FilterGroupsProps) {
  const getOptions: Option[] = GET_OPTIONS.map((o) => ({
    value: o.value,
    label: o.label,
    // Near You has no count until there is a point; In Your Stores, until
    // there are stores to look in.
    count:
      (o.value === 'near' && !filters.near) || (o.value === 'stores' && !storesKnown) ? null : (counts.get[o.value] ?? 0),
    busy: o.value === 'near' && near === 'locating',
  }))

  // A type nobody stocks yet stays out of the list, unless it's ticked.
  const typeOptions: Option[] = departmentTypes(department)
    .map((t) => ({ ...t, count: counts.type[t.value] ?? 0 }))
    .filter((t) => t.count > 0 || filters.types.includes(t.value))

  const priceOptions: Option[] = PRICE_BANDS.map((p) => ({
    value: p.value,
    label: p.label,
    count: counts.price[p.value] ?? 0,
  }))

  const nearFailure = near === 'denied' || near === 'unavailable' || near === 'unsupported' ? NEAR_COPY[near] : null

  return (
    <div className="flex flex-col gap-4">
      <Group
        idPrefix={idPrefix}
        group="get"
        legend={FILTER_COPY.getLegend}
        options={getOptions}
        checked={filters.get}
        onToggle={onToggle}
      >
        <p role="status" className={cn('font-body text-xs text-charcoal-soft', nearFailure && 'mt-1')}>
          {nearFailure}
        </p>
      </Group>
      {typeOptions.length > 0 && (
        <Group
          idPrefix={idPrefix}
          group="type"
          legend={FILTER_COPY.typeLegend}
          options={typeOptions}
          checked={filters.types}
          onToggle={onToggle}
        />
      )}
      <Group
        idPrefix={idPrefix}
        group="price"
        legend={FILTER_COPY.priceLegend}
        options={priceOptions}
        checked={filters.price}
        onToggle={onToggle}
      />
    </div>
  )
}
