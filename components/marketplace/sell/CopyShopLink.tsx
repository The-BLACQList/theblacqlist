'use client'

import { useState } from 'react'
import { Check, Link2 } from 'lucide-react'

/** Shop Home's Copy Shop Link. The path is the storefront; the origin is the site the seller is on. */
export function CopyShopLink({ path, className }: { path: string; className: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      className={className}
      data-testid="shop-copy-link"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(`${window.location.origin}${path}`)
          setCopied(true)
          window.setTimeout(() => setCopied(false), 2500)
        } catch {
          // Clipboard blocked: the View Your Shop link beside it still works.
        }
      }}
    >
      {copied ? <Check className="size-4 shrink-0" aria-hidden="true" /> : <Link2 className="size-4 shrink-0" aria-hidden="true" />}
      <span aria-live="polite">{copied ? 'Link Copied' : 'Copy Shop Link'}</span>
    </button>
  )
}
