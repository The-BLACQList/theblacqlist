'use client'

// Ticket 214: placed before the first list results. Opens the sheet once on
// this device when the shopper has no stores and hasn't tapped Not Now.

import { useEffect } from 'react'

import { askForMyStores } from '@/lib/marketplace/myStores/client'

export function MyStoresPrompt() {
  useEffect(() => {
    void askForMyStores()
  }, [])
  return null
}
