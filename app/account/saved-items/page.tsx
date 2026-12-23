import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'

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

  return <SavedItemsView saved={saved} />
}
