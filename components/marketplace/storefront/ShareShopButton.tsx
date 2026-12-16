'use client'

import { useState } from 'react'
import { Check, Share2 } from 'lucide-react'

import { STOREFRONT_COPY as COPY } from './copy'

// Track 3c: Share on the storefront. The phone's share sheet where there is
// one, else the link is copied.

export function ShareShopButton({ name }: { name: string }) {
  const [note, setNote] = useState<string | null>(null)

  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}`
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: name, url })
        return
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setNote(COPY.copied)
    } catch {
      setNote(COPY.copyFailed)
    }
  }

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={share}
        aria-label={COPY.shareShop(name)}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white px-5 font-subhead text-sm font-bold text-brand-black ring-1 ring-charcoal/20 hover:ring-charcoal/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
        data-testid="storefront-share"
      >
        {note === COPY.copied ? (
          <Check className="size-4" aria-hidden="true" />
        ) : (
          <Share2 className="size-4" aria-hidden="true" />
        )}
        {COPY.share}
      </button>
      <p aria-live="polite" className="font-body text-xs text-charcoal-soft">
        {note}
      </p>
    </div>
  )
}
