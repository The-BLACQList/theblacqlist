'use client'

import Link from 'next/link'
import { useSyncExternalStore } from 'react'
import { ChevronRight, History } from 'lucide-react'

import type { ResumeItem } from '@/lib/account/resume'

/** The Add Your Business draft key (QuickStart.tsx draftKey, business mode). */
export const BUSINESS_DRAFT_KEY = 'draft-add-business-v2'

const noSubscribe = () => () => {}

/** True when this browser holds an Add Your Business draft with a name in it. */
export function hasBusinessDraft(raw: string | null): boolean {
  if (!raw) return false
  try {
    const name = (JSON.parse(raw) as { answers?: { name?: unknown } }).answers?.name
    return typeof name === 'string' && name.trim().length > 0
  } catch {
    return false
  }
}

function readDraft(): boolean {
  try {
    return hasBusinessDraft(window.localStorage.getItem(BUSINESS_DRAFT_KEY))
  } catch {
    return false
  }
}

/**
 * Ticket 389: the Add Your Business draft as one line, over the Pick Up strip
 * on the For You page. No draft in this browser, nothing.
 */
export function BusinessDraftLink() {
  const draft = useSyncExternalStore(noSubscribe, readDraft, () => false)
  if (!draft) return null
  return (
    <Link
      href="/add-business?as=business"
      className="flex min-h-11 items-center gap-3 rounded-[6px] border border-hairline bg-white px-4 py-3 hover:border-gold"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate font-subhead text-sm font-semibold text-brand-black">Finish Adding Your Business</span>
        <span className="block font-body text-xs text-charcoal-soft">Your answers are saved on this device.</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-charcoal-soft" aria-hidden="true" />
    </Link>
  )
}

/**
 * Ticket 363: Pick Up Where You Left Off. The server sends what it found;
 * this adds the Add Your Business draft kept in the browser. Nothing to pick
 * up, no card.
 */
export function ResumeCard({ items, max = 3 }: { items: ResumeItem[]; max?: number }) {
  const draft = useSyncExternalStore(noSubscribe, readDraft, () => false)
  const rows = [
    ...(draft
      ? [
          {
            key: 'business_draft',
            label: 'Finish Adding Your Business',
            detail: 'Your answers are saved on this device.',
            href: '/add-business?as=business',
          },
        ]
      : []),
    ...items,
  ].slice(0, max)
  if (rows.length === 0) return null

  return (
    <section aria-labelledby="resume-heading" className="rounded-2xl border border-charcoal/10 bg-white p-5">
      <div className="mb-3 flex items-center gap-2">
        <History className="size-4 text-amber-700" aria-hidden="true" />
        <h2 id="resume-heading" className="font-headline text-lg text-brand-black">
          Pick Up Where You Left Off
        </h2>
      </div>
      <ul className="divide-y divide-charcoal/10">
        {rows.map((row) => (
          <li key={row.key}>
            <Link href={row.href} className="flex min-h-11 items-center gap-3 py-3 hover:text-amber">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-subhead text-sm font-semibold text-brand-black">{row.label}</span>
                <span className="block font-body text-xs text-charcoal-soft">{row.detail}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-charcoal-soft" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
