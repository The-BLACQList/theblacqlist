'use client'

// Ticket 404: Keep Shopping, one row for a signed-in shopper: their saved
// items and the items from their orders, newest first. The Shop home is
// cached for everyone, so the row is read in the browser, and only once a
// session is present. Signed out, empty or failed: nothing is drawn.

import { useEffect, useState } from 'react'

import { SAVED_ITEMS_PATH } from '@/lib/marketplace/productSaves'
import type { ShopItem } from '@/lib/marketplace/shopItem'
import { createClient } from '@/lib/supabase/client'

import { KEEP_SHOPPING } from './copy'
import { ShopItemCard } from './ShopItemCard'
import { ShopRow } from './ShopRow'

export function KeepShopping() {
  const [items, setItems] = useState<ShopItem[]>([])

  useEffect(() => {
    let live = true
    void (async () => {
      try {
        const { data } = await createClient().auth.getSession()
        if (!data.session) return
        const res = await fetch('/api/marketplace/keep-shopping')
        if (!res.ok) return
        const json = (await res.json()) as { items?: ShopItem[] }
        if (live) setItems(json.items ?? [])
      } catch {
        // No row: the page works without it.
      }
    })()
    return () => {
      live = false
    }
  }, [])

  return (
    <ShopRow id="shop-row-keep" title={KEEP_SHOPPING.title} moreHref={SAVED_ITEMS_PATH} count={items.length}>
      {items.map((item) => (
        <ShopItemCard key={`${item.kind}:${item.id}`} item={item} />
      ))}
    </ShopRow>
  )
}
