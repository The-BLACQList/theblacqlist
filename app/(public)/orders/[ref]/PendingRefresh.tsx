'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

// Ticket 226. Stripe sends the shopper back a moment before its webhook
// lands. While the order is still pending, read the page again every few
// seconds (up to a minute) so it turns into the receipt by itself.

export function PendingRefresh() {
  const router = useRouter()
  useEffect(() => {
    let tries = 0
    const id = window.setInterval(() => {
      tries += 1
      if (tries > 20) window.clearInterval(id)
      else router.refresh()
    }, 3000)
    return () => window.clearInterval(id)
  }, [router])
  return null
}
