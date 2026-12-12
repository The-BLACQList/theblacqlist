// Ticket 217: an outbound tap on the product page, counted like any CTA
// (POST /api/marketplace/cta-click). The link itself is the brand's or the
// store's own URL, untouched: no affiliate or tracking parameters are added.

export function countClick(args: {
  productId: string
  ctaType: 'online-store' | 'meet-maker'
  url: string
  storeId?: string
}): void {
  const body = JSON.stringify({
    entity_type: 'product',
    entity_id: args.productId,
    cta_type: args.ctaType,
    destination_url: args.url,
    ...(args.storeId ? { store_id: args.storeId } : {}),
  })
  try {
    if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
      navigator.sendBeacon('/api/marketplace/cta-click', new Blob([body], { type: 'application/json' }))
      return
    }
    void fetch('/api/marketplace/cta-click', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {})
  } catch {
    // A lost count never blocks the link.
  }
}
