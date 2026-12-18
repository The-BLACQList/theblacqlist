'use client'

import { useEffect, useId, useSyncExternalStore } from 'react'
import { Globe } from 'lucide-react'

import { trackSiteImport } from '@/lib/analytics/siteImport'
import type { ImportSurface } from '@/lib/import/importEvents'

// Ticket 392: Fill Your Page from Your Website. The first thing a claimer sees
// on the edit page (and a new page on its finish page, when step 0 wasn't
// used). It opens the same import sheet as the slim bar. Not Now, or an
// import that brings something in, closes it for that page in this browser;
// the slim bar stays either way.

const CHANGED = 'bl:fill-card'

function storageKey(listingId: string): string {
  return `bl:fill-card:${listingId}`
}

/** True when this browser has closed the card for this page. */
export function fillCardClosed(listingId: string): boolean {
  try {
    return window.localStorage.getItem(storageKey(listingId)) !== null
  } catch {
    return false
  }
}

/** Close the card for this page: the owner said Not Now, or imported. */
export function closeFillCard(listingId: string, why: 'not_now' | 'imported'): void {
  try {
    window.localStorage.setItem(storageKey(listingId), why)
  } catch {
    // Storage is off; the card still closes until the page reloads.
  }
  window.dispatchEvent(new Event(CHANGED))
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGED, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(CHANGED, onChange)
    window.removeEventListener('storage', onChange)
  }
}

/**
 * Whether the card is still open for this page. Open on the server, so most
 * owners see it without a jump; an owner who closed it sees it go at once.
 */
export function useFillCardOpen(listingId: string): boolean {
  // Storage can't be read, so a close only lasts this visit.
  const closed = useSyncExternalStore(subscribe, () => fillCardClosed(listingId), () => false)
  return !closed
}

// Ticket 394: every page with a website gets the card (restaurants, creatives,
// professionals, vendors and service pages too). Jobs and events don't.
const NO_CARD_TYPES = new Set(['job', 'event'])

/**
 * Which import doors a page shows (ticket 392). The Fill card: flag on, not
 * closed here, not a job or event, not yet full. The slim bar: always
 * on the edit page; on a new page once the card is gone.
 */
export function importDoors(page: {
  mode: 'new' | 'edit'
  fillCard: boolean
  cardOpen: boolean
  percent: number
  entityType: string
}): { card: boolean; bar: boolean } {
  const card =
    page.fillCard && page.cardOpen && page.percent < 100 && !NO_CARD_TYPES.has(page.entityType)
  return { card, bar: page.mode === 'edit' || (page.fillCard && !card) }
}

const PRIMARY =
  'inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-brand-black px-5 font-subhead text-sm font-bold text-white hover:bg-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-black focus-visible:ring-offset-2'
const SECONDARY =
  'inline-flex h-11 items-center justify-center rounded-lg px-4 font-subhead text-sm font-semibold text-brand-black underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-black'

export function FillCard({
  listingId,
  percent,
  surface,
  onFill,
}: {
  listingId: string
  /** The strength meter's percent. */
  percent: number
  surface: ImportSurface
  onFill: () => void
}) {
  const titleId = useId()
  useEffect(() => trackSiteImport('shown', surface, listingId, 'card'), [listingId, surface])

  return (
    <section
      aria-labelledby={titleId}
      data-testid="fill-card"
      className="flex flex-col gap-4 rounded-xl border border-charcoal/10 bg-white px-5 py-5"
    >
      <div className="flex min-w-0 items-start gap-3">
        <Globe className="mt-1 size-5 shrink-0 text-brand-black" aria-hidden="true" />
        <div className="min-w-0">
          <h2 id={titleId} className="font-headline text-xl leading-snug text-brand-black">
            Fill Your Page from Your Website
          </h2>
          <p className="mt-1 font-body text-sm leading-relaxed text-charcoal">
            Your page is {percent}% done. Paste your link and we&apos;ll fill in the rest. You pick what stays.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:pl-8">
        <button type="button" className={PRIMARY} onClick={onFill}>
          Fill In My Page
        </button>
        <button
          type="button"
          className={SECONDARY}
          onClick={() => {
            trackSiteImport('skipped', surface, listingId, 'card')
            closeFillCard(listingId, 'not_now')
          }}
        >
          Not Now
        </button>
      </div>
    </section>
  )
}
