'use client'

// Ticket 214: the header chip on Shop pages. "Pick Your Stores" with no picks,
// then the store's name or "{n} Stores". Tapping it opens the sheet, and focus
// comes back here when the sheet closes.

import { MapPin } from 'lucide-react'

import { openMyStoresSheet, useMyStores } from '@/lib/marketplace/myStores/client'
import { chipLabel } from '@/lib/marketplace/myStores/shared'

export function MyStoresChip() {
  const { status, stores } = useMyStores()
  const label = status === 'ready' ? chipLabel(stores) : 'My Stores'
  return (
    <button
      type="button"
      data-my-stores-chip=""
      aria-haspopup="dialog"
      onClick={(e) => openMyStoresSheet(e.currentTarget)}
      className="inline-flex min-h-[44px] max-w-full items-center gap-1.5 rounded-full border border-charcoal/15 bg-white px-4 font-subhead text-sm font-semibold text-brand-black hover:border-amber-gold focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
    >
      <MapPin className="size-4 shrink-0 text-amber" aria-hidden="true" />
      <span className="truncate">{label}</span>
    </button>
  )
}
