'use client'

// Track 3: opens the My Stores sheet (ticket 214) from Shop Home's Near You
// strip. Focus goes back to this button when the sheet closes.

import { Store } from 'lucide-react'

import { openMyStoresSheet } from '@/lib/marketplace/myStores/client'

export function PickStoresButton({ label, className }: { label: string; className?: string }) {
  return (
    <button type="button" onClick={(e) => openMyStoresSheet(e.currentTarget)} className={className}>
      <Store className="size-4 shrink-0" aria-hidden="true" />
      {label}
    </button>
  )
}
