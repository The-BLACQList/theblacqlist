'use client'

import * as Sentry from '@sentry/nextjs'
import { useEffect } from 'react'

import { LOAD_ERROR } from '@/components/marketplace/home/copy'
import { isConnectionDrop } from '@/lib/net/callAction'

/**
 * Ticket 215: a Shop home read failed (lib/marketplace/shopHome.ts throws).
 * The header and department bar stay; Try Again refetches and re-renders the
 * page (Next 16 `retry`, as in app/error.tsx).
 */
export default function ShopHomeError({
  error,
  retry,
}: {
  error: Error & { digest?: string }
  retry: () => void
}) {
  useEffect(() => {
    if (!isConnectionDrop(error)) Sentry.captureException(error)
  }, [error])

  return (
    <div className="min-h-[60vh] bg-cream px-4 py-16">
      <section
        role="alert"
        data-testid="shop-home-error"
        className="mx-auto flex max-w-md flex-col items-center rounded-2xl bg-white p-8 text-center ring-1 ring-charcoal/10"
      >
        <h1 className="font-headline text-2xl text-brand-black">{LOAD_ERROR.title}</h1>
        <p className="mt-2 font-body text-sm text-charcoal-soft">{LOAD_ERROR.body}</p>
        <button
          type="button"
          onClick={() => retry()}
          className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-full bg-brand-black px-6 font-subhead text-sm font-bold text-white hover:bg-charcoal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
        >
          {LOAD_ERROR.retry}
        </button>
      </section>
    </div>
  )
}
