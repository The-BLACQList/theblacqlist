import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'

import Link from 'next/link'

import { SavedLists } from '@/components/account/lists/SavedLists'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { BTN_PRIMARY, PAGE } from '@/components/signed-in/member/look'
import { isFeatureEnabled } from '@/lib/env'
import { isShopSelling } from '@/lib/marketplace/purchasable'
import { getSavedLists } from '@/lib/marketplace/savedLists/server'
import { LISTS_COPY, LISTS_PATH, PENDING_RETURN_PATH, type SavedListSummary } from '@/lib/marketplace/savedLists/shared'
import { createClient } from '@/lib/supabase/server'

// Ticket 219: Your Saved Lists (S7 A, a list of lists). Every list gets the
// same weight: its name, item count, last shopped date, the Weekly label, the
// Since line and Shop This List Again. The Since line comes from the catalog
// alone, never a Cue call. Read with the shopper's own client: RLS shows a
// list to its owner and no one else. A list shows what someone buys, so the
// page is never indexed.

export const metadata: Metadata = { title: LISTS_COPY.title, robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default async function SavedListsPage({
  searchParams,
}: {
  searchParams: Promise<{ save?: string }>
}) {
  if (!isFeatureEnabled('marketplaceOpen')) notFound()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    const pending = (await searchParams).save === 'pending'
    redirect(`/sign-in?next=${encodeURIComponent(pending ? PENDING_RETURN_PATH : LISTS_PATH)}`)
  }

  // Ticket 364: with the habits flag on, each list also counts what's new
  // since the last visit, and this visit becomes the new mark.
  const habitsOn = isFeatureEnabled('habits')
  let lists: SavedListSummary[] | null
  try {
    lists = await getSavedLists(supabase, user.id, { habits: habitsOn })
  } catch {
    lists = null
  }

  const savedLists = (
    <SavedLists
      initial={lists}
      cueReady={isFeatureEnabled('aiAssistant')}
      cartReady={isShopSelling()}
      habitsOn={habitsOn}
    />
  )

  // Ticket 431: the new look. Off the flag, the page below is unchanged.
  if (isFeatureEnabled('signedInRefresh')) {
    return (
      <div className={PAGE} data-testid="saved-lists-view">
        <PageHeader
          id="saved-lists-heading"
          eyebrow="My Account"
          title={LISTS_COPY.title}
          sub={LISTS_COPY.intro}
          actions={
            lists?.length ? (
              <Link href="/marketplace#shop-list" className={BTN_PRIMARY}>
                Write a New List
              </Link>
            ) : undefined
          }
        />
        <div>{savedLists}</div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 id="saved-lists-heading" tabIndex={-1} className="mb-2 font-headline text-3xl text-brand-black focus:outline-none">
        {LISTS_COPY.title}
      </h1>
      <p className="mb-6 font-body text-sm text-charcoal">{LISTS_COPY.intro}</p>
      {savedLists}
    </div>
  )
}
