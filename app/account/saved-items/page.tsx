import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Bookmark } from 'lucide-react'

import { SHOP_GRID_CLASS, ShopItemCard } from '@/components/marketplace/home/ShopItemCard'
import { SavedItemsView } from '@/components/signed-in/member/ShopperViews'
import { isFeatureEnabled } from '@/lib/env'
import { SAVE_COPY, SAVED_ITEMS_PATH } from '@/lib/marketplace/productSaves'
import { loadSavedItems, type SavedItems } from '@/lib/marketplace/savedItems'
import { createClient } from '@/lib/supabase/server'

// Track 3d Save Products (founder pick "mix of b and c", 2026-12-15): the
// items a shopper bookmarked in the Shop, newest save first, as the same Shop
// cards. What someone saves is private, so the page is never indexed.

export const metadata: Metadata = { title: SAVE_COPY.title, robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default async function SavedItemsPage() {
  if (!isFeatureEnabled('marketplaceOpen')) notFound()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(SAVED_ITEMS_PATH)}`)

  let saved: SavedItems | null
  try {
    saved = await loadSavedItems(supabase, user.id)
  } catch (err) {
    console.error('[saved-items] load failed', err instanceof Error ? err.message : err)
    saved = null
  }

  // Ticket 431: the new look. Off the flag, the page below is unchanged.
  if (isFeatureEnabled('signedInRefresh')) return <SavedItemsView saved={saved} />

  return (
    <div className="mx-auto max-w-6xl px-4 py-8" data-testid="saved-items">
      <h1 className="mb-1 font-headline text-3xl text-brand-black">{SAVE_COPY.title}</h1>
      {saved && saved.items.length > 0 && (
        <p className="mb-6 font-body text-sm text-charcoal">{SAVE_COPY.count(saved.items.length)}</p>
      )}

      {!saved ? (
        <div className="mt-6 rounded-2xl bg-white p-6 ring-1 ring-charcoal/10" role="alert" data-testid="saved-items-error">
          <h2 className="font-headline text-xl text-brand-black">{SAVE_COPY.loadFailed}</h2>
          <p className="mt-1 font-body text-sm text-charcoal">{SAVE_COPY.loadFailedBody}</p>
        </div>
      ) : saved.items.length === 0 ? (
        <div className="mt-6 flex flex-col items-center rounded-2xl bg-white px-6 py-12 text-center ring-1 ring-charcoal/10" data-testid="saved-items-empty">
          <span className="flex size-12 items-center justify-center rounded-full bg-amber-gold/20 text-brand-black">
            <Bookmark className="size-5" aria-hidden="true" />
          </span>
          <h2 className="mt-4 font-headline text-xl text-brand-black">{SAVE_COPY.emptyTitle}</h2>
          <p className="mt-1 max-w-sm font-body text-sm text-charcoal">
            {saved.gone > 0 ? SAVE_COPY.gone(saved.gone) : SAVE_COPY.emptyBody}
          </p>
          <Link
            href="/marketplace"
            className="mt-5 inline-flex min-h-11 items-center rounded-full bg-brand-black px-5 font-subhead text-sm font-semibold text-white hover:bg-charcoal"
          >
            {SAVE_COPY.browse}
          </Link>
        </div>
      ) : (
        <>
          <div className={SHOP_GRID_CLASS} data-testid="saved-items-grid">
            {saved.items.map((item) => (
              <ShopItemCard key={`${item.kind}:${item.id}`} item={item} />
            ))}
          </div>
          {saved.gone > 0 && (
            <p className="mt-8 font-body text-sm text-charcoal-soft" data-testid="saved-items-gone">
              {SAVE_COPY.gone(saved.gone)}
            </p>
          )}
        </>
      )}
    </div>
  )
}
