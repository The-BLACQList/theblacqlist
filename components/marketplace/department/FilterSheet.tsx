'use client'

// Ticket 216: Filters on a phone (S6 A). The button shows how many filters
// are on and opens a bottom sheet with the same groups as the sidebar. A
// change applies at once, so the grid behind is already right when the
// shopper taps Show Results.

import * as Dialog from '@radix-ui/react-dialog'
import { SlidersHorizontal, X } from 'lucide-react'
import { useState } from 'react'

import { FILTER_COPY } from './copy'
import { FilterGroups, type FilterGroupsProps } from './FilterGroups'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'

/** "Filters" or "Filters (2)" */
export function filtersButtonLabel(active: number): string {
  return active > 0 ? `${FILTER_COPY.open} (${active})` : FILTER_COPY.open
}

/** "Show 12 Results" */
export function showResultsLabel(n: number): string {
  return `Show ${n} ${n === 1 ? 'Result' : 'Results'}`
}

export function FilterSheet({
  active,
  results,
  ...groups
}: Omit<FilterGroupsProps, 'idPrefix'> & { active: number; results: number }) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        data-testid="department-filters-button"
        className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-charcoal/20 bg-white px-4 font-subhead text-sm font-semibold text-brand-black hover:border-amber lg:hidden ${focusRing}`}
      >
        <SlidersHorizontal className="size-4" aria-hidden="true" />
        {filtersButtonLabel(active)}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/60" />
        <Dialog.Content
          data-testid="department-filters-sheet"
          aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-[60] mx-auto flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-2xl bg-white shadow-xl sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-2xl"
        >
          <div className="px-5 pb-2 pr-14 pt-5 sm:px-6 sm:pt-6">
            <Dialog.Title className="font-headline text-2xl text-brand-black">{FILTER_COPY.heading}</Dialog.Title>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3 sm:px-6">
            <FilterGroups idPrefix="sheet" {...groups} />
          </div>
          <div className="border-t border-charcoal/10 px-5 py-4 sm:px-6">
            <Dialog.Close
              className={`inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-brand-black px-6 font-subhead text-sm font-bold text-white hover:bg-charcoal ${focusRing}`}
            >
              {showResultsLabel(results)}
            </Dialog.Close>
          </div>
          <Dialog.Close
            aria-label={FILTER_COPY.close}
            className={`absolute right-3 top-3 inline-flex size-11 items-center justify-center rounded-full text-charcoal-soft hover:bg-[#f5f5f7] hover:text-brand-black ${focusRing}`}
          >
            <X className="size-5" aria-hidden="true" />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
