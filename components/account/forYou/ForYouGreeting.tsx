import Link from 'next/link'
import type { ReactNode } from 'react'

import { composeGreetingChips, type GreetingChip, weekdayOf } from '@/lib/account/greeting'
import { interestsKey, picksFor, placesFor, weekFor } from '@/lib/account/forYouReads'
import { memberSavedIds } from '@/lib/account/memberReads'
import { TUNE_UNTIL } from '@/lib/account/picks'
import type { createClient } from '@/lib/supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

/**
 * Ticket 389 (My Account round 2): the light greeting. "Good Morning, Ana."
 * with the date and city above it, a claim in review when there is one, and
 * the chips, which stream in on their own (they count what the blocks below
 * found). Replaces the black band for members on the For You page.
 */
export function ForYouGreeting({
  line,
  date,
  cityName,
  notice,
  chips,
}: {
  line: string
  date: string
  cityName: string | null
  notice?: ReactNode
  chips: ReactNode
}) {
  return (
    <section aria-labelledby="account-greeting" className="flex flex-col gap-4">
      <div>
        <p className="font-subhead text-sm text-charcoal">{[date, cityName].filter(Boolean).join(' · ')}</p>
        <h1
          id="account-greeting"
          className="mt-1 font-headline font-medium text-[clamp(32px,4vw,44px)] leading-[1.08] tracking-[-0.01em] text-ink text-balance"
        >
          {line}
        </h1>
      </div>
      {notice}
      {chips}
    </section>
  )
}

export function GreetingChipList({ chips }: { chips: GreetingChip[] }) {
  if (chips.length === 0) return null
  return (
    <ul aria-label="New for You" className="m-0 flex list-none flex-wrap gap-2 p-0">
      {chips.map((c) => (
        <li key={c.key} className="max-w-full">
          <Link
            href={c.href}
            className="inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-full border border-hairline bg-white px-4 font-subhead text-sm font-semibold text-ink hover:border-gold hover:bg-off-white"
          >
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-gold" />
            <span className="truncate">{c.label}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** The chips: they wait for the picks, Your Places and the week, read once and shared. */
export async function GreetingChipsIsland({
  supabase,
  userId,
  interests,
  savedCount,
  timezone,
}: {
  supabase: Client
  userId: string
  interests: string[]
  savedCount: number
  timezone: string | null
}) {
  const key = interestsKey(interests)
  const [picks, places, week, savedList] = await Promise.all([
    picksFor(supabase, userId, key),
    placesFor(supabase, userId, key),
    weekFor(supabase, userId, key),
    memberSavedIds(supabase, userId).catch(() => [] as string[]),
  ])
  const saved = new Set(savedList)
  const event = [week.hero, ...week.more]
    .flatMap((c) => (c && c.kind === 'event' && saved.has(c.listingId) ? [c] : []))
    .sort((a, b) => a.sortAt - b.sortAt)[0]
  const chips = composeGreetingChips({
    updated: places.updated,
    picks: (picks.cover ? 1 : 0) + picks.more.length,
    saved: savedCount,
    interests: interests.length,
    tuneUntil: TUNE_UNTIL,
    event: event ? { title: event.title, weekday: weekdayOf(event.sortAt, event.timezone ?? timezone), href: event.href } : null,
  })
  return <GreetingChipList chips={chips} />
}
