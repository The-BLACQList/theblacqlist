'use client'

import type { Ref } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { tabsWithChanges, type EditTab, type EditTabId } from '@/lib/listings/editTabs'
import { statusText, type TilePeek, type TileStatus } from '@/lib/listings/sectionTiles'
import { useChangedCards } from './ProfileSave'

// =============================================================================
// Ticket 395: Editor Section Tiles (founder pick B, 2026-12-18).
// =============================================================================
// The overview: one tile per section with its status ("✓ Done", "2 to Fill"),
// a peek at what's there and a dot for unsaved changes. A tile opens its
// section; the section's bar goes back to All Sections or on to the next.
// =============================================================================

export function tileId(id: EditTabId): string {
  return `edit-tile-${id}`
}

export function sectionPanelId(id: EditTabId): string {
  return `edit-section-${id}`
}

export interface TileInfo {
  tab: EditTab
  status: TileStatus
  peek: TilePeek
  /** "Comes with {plan}" when a plan limit or a kept find waits here. */
  plan?: string
}

interface OverviewProps {
  tiles: readonly TileInfo[]
  onOpen: (id: EditTabId) => void
}

export function SectionOverview({ tiles, onOpen }: OverviewProps) {
  const changed = tabsWithChanges(useChangedCards())
  return (
    <section aria-labelledby="edit-sections-heading" data-testid="section-tiles" className="flex flex-col gap-3">
      <h2 id="edit-sections-heading" className="font-headline text-xl text-brand-black">
        Your Page, Section by Section
      </h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-3 2xl:grid-cols-4">
        {tiles.map(({ tab, status, peek, plan }) => {
          const text = statusText(status)
          const dirty = changed.has(tab.id)
          return (
            <li key={tab.id} className="min-w-0">
              <button
                type="button"
                id={tileId(tab.id)}
                onClick={() => onOpen(tab.id)}
                data-testid={`section-tile-${tab.id}`}
                className="flex h-full min-h-28 w-full min-w-0 flex-col gap-1.5 rounded-xl border border-charcoal/10 bg-white p-3.5 text-left transition-colors hover:border-charcoal/30 hover:bg-charcoal/[0.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold/60"
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="font-subhead text-sm font-bold leading-snug text-brand-black">{tab.label}</span>
                  {dirty && (
                    <>
                      <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-amber" />
                      <span className="sr-only">(unsaved changes)</span>
                    </>
                  )}
                </span>
                {text && (
                  <span
                    className={cn(
                      'font-subhead text-xs font-semibold',
                      status?.kind === 'done' ? 'text-green-700' : 'text-amber'
                    )}
                  >
                    {text}
                  </span>
                )}
                {peek.thumbs.length > 0 && (
                  <span className="flex gap-1" aria-hidden="true">
                    {peek.thumbs.map((url) => (
                      // eslint-disable-next-line @next/next/no-img-element -- small storage thumbnails, as in the preview
                      <img key={url} src={url} alt="" className="size-9 rounded-md object-cover" loading="lazy" />
                    ))}
                  </span>
                )}
                {peek.lines.map((line) => (
                  <span key={line} className="truncate font-body text-xs text-charcoal-soft">
                    {line}
                  </span>
                ))}
                {plan && (
                  <span className="mt-auto pt-1 font-subhead text-xs font-semibold text-brand-black">
                    Comes with {plan}
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

const BAR_BUTTON =
  'inline-flex h-11 items-center gap-1.5 rounded-lg border border-charcoal/20 bg-white px-3.5 font-subhead text-sm font-semibold text-brand-black hover:bg-charcoal/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold/60'

interface BarProps {
  next: EditTab | null
  onAll: () => void
  onNext: (id: EditTabId) => void
}

/** "← All Sections" and "Next: {label} →", at the top and the end of a section. */
export function SectionBar({ next, onAll, onNext }: BarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <button type="button" className={BAR_BUTTON} onClick={onAll}>
        <ArrowLeft className="size-4" aria-hidden="true" />
        All Sections
      </button>
      {next && (
        <button type="button" className={BAR_BUTTON} onClick={() => onNext(next.id)}>
          Next: {next.label}
          <ArrowRight className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

/** The open section's heading. Focus moves here when a section opens. */
export function SectionHeading({ label, id, ref }: { label: string; id: string; ref?: Ref<HTMLHeadingElement> }) {
  return (
    <h2 ref={ref} id={id} tabIndex={-1} className="font-headline text-2xl text-brand-black outline-none">
      {label}
    </h2>
  )
}

interface NextUpProps {
  label: string
  onGo: () => void
}

/** "Next Up: Hours →", to the first thing still missing. */
export function NextUpButton({ label, onGo }: NextUpProps) {
  return (
    <button
      type="button"
      onClick={onGo}
      data-testid="next-up"
      className="inline-flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-brand-black px-4 py-2.5 text-left font-subhead text-sm font-bold text-white hover:bg-brand-black/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold/60 sm:w-auto sm:justify-start"
    >
      <span className="min-w-0">Next Up: {label}</span>
      <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
    </button>
  )
}
