'use client'

import { useEffect } from 'react'
import { showPage } from '@/lib/account/shownPage'

/**
 * Tells the menu which business this Home is about (ticket 456). The address
 * doesn't say, and the page on screen can differ from the last one chosen: a
 * Share Your Page link names its own, and Back can bring an earlier one back.
 */
export function ShownPage({ id, newest }: { id: string; newest: boolean }) {
  useEffect(() => {
    showPage(id, newest)
  }, [id, newest])
  return null
}
