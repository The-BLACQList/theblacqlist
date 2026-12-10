'use client'

import * as Sentry from '@sentry/nextjs'
import Link from 'next/link'
import { useEffect } from 'react'

import { NodeConstellation } from '@/components/brand/NodeConstellation'
import { Button } from '@/components/ui/button'
import { GoldBrandMark } from '@/components/ui/gold-brand-mark'
import { isConnectionDrop } from '@/lib/net/callAction'

/**
 * Ticket 356. Any page that breaks lands here, inside the root layout, so the
 * header and footer stay and the visitor gets Try Again instead of a blank
 * "Application error" screen (global-error.tsx now only covers the root layout
 * itself). Real errors are reported to Sentry; a dropped connection is not.
 */
export default function AppError({
  error,
  retry,
}: {
  error: Error & { digest?: string }
  retry: () => void
}) {
  const dropped = isConnectionDrop(error)

  useEffect(() => {
    if (!dropped) Sentry.captureException(error)
  }, [error, dropped])

  return (
    <section className="relative isolate grid min-h-[70vh] place-items-center overflow-hidden bg-ground px-4 py-16">
      <NodeConstellation
        className="pointer-events-none absolute left-1/2 top-1/2 -z-10 -translate-x-1/2 -translate-y-1/2 opacity-25"
        style={{ width: 'min(140vw, 760px)' }}
      />
      <div className="flex max-w-md flex-col items-center text-center">
        <GoldBrandMark className="h-16 w-16" />
        <h1 className="mt-6 text-3xl font-light text-off-white md:text-4xl [text-wrap:balance]">
          {dropped ? 'Your Connection Dropped' : 'Something Didn’t Load'}
        </h1>
        <p className="mt-4 text-base leading-relaxed text-ink-soft [text-wrap:pretty]">
          {dropped
            ? 'Check your signal, then try again.'
            : 'Try again, or head home. If it keeps happening, we’ve been told.'}
        </p>
        <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Button
            type="button"
            onClick={() => retry()}
            variant="brandGold"
            size="lg"
            className="focus-visible:ring-amber-gold focus-visible:ring-offset-ground"
          >
            Try Again
          </Button>
          <Button
            asChild
            variant="outline"
            size="lg"
            className="border-gold/60 bg-transparent text-off-white hover:bg-white/10 hover:text-off-white focus-visible:ring-amber-gold focus-visible:ring-offset-ground"
          >
            <Link href="/">Go Home</Link>
          </Button>
        </div>
      </div>
    </section>
  )
}
