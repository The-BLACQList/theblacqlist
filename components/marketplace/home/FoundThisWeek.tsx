'use client'

// Ticket 404 (round 8b "B, Mapped", founder 2026-12-18): Found This Week, the
// owner carousel under the list card. A big shop photo, a near-black scrim on
// the left under the words, the shop's name, city and one line, and Visit
// Shop. Swipe on a phone, with the next card peeking; Previous and Next
// buttons from 1024px. No autoplay, and no slide animation with reduced
// motion. Which shops and their order are decided on the server
// (lib/marketplace/foundThisWeek.ts).

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'

import { resolveRemoteImage } from '@/lib/listings/coverImage'
import type { FoundShop } from '@/lib/marketplace/foundThisWeek'
import { cn } from '@/lib/utils'

import { FOUND_ROW } from './copy'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'

export function FoundThisWeek({ shops, className }: { shops: FoundShop[]; className?: string }) {
  const track = useRef<HTMLDivElement>(null)
  const [current, setCurrent] = useState(0)

  // The slide most in view is the current one, for the dots and the buttons.
  useEffect(() => {
    const root = track.current
    if (!root) return
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setCurrent(Number((e.target as HTMLElement).dataset.slide))
        }
      },
      { root, threshold: 0.6 }
    )
    root.querySelectorAll('[data-slide]').forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [shops.length])

  const go = (to: number) => {
    const root = track.current
    const slide = root?.querySelector<HTMLElement>(`[data-slide="${to}"]`)
    if (!root || !slide) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    root.scrollTo({ left: slide.offsetLeft - root.offsetLeft, behavior: reduce ? 'auto' : 'smooth' })
  }

  return (
    <section
      aria-labelledby="found-this-week"
      aria-roledescription="carousel"
      data-testid="found-this-week"
      className={cn('relative min-w-0', className)}
    >
      <h2 id="found-this-week" className="sr-only">
        {FOUND_ROW.title}
      </h2>
      <div
        ref={track}
        className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 [scrollbar-width:none] md:-mx-6 md:scroll-px-6 md:px-6 lg:mx-0 lg:scroll-px-0 lg:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {shops.map((shop, i) => (
          <FoundSlide key={shop.id} shop={shop} index={i} total={shops.length} />
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="flex gap-1.5" aria-hidden="true" data-testid="found-dots">
          {shops.map((s, i) => (
            <span
              key={s.id}
              className={cn('h-1.5 rounded-full transition-all motion-reduce:transition-none', i === current ? 'w-5 bg-brand-black' : 'w-1.5 bg-charcoal/25')}
            />
          ))}
        </div>
        <div className="hidden gap-2 lg:flex">
          {(
            [
              [-1, FOUND_ROW.previous, ArrowLeft],
              [1, FOUND_ROW.next, ArrowRight],
            ] as const
          ).map(([dir, label, Icon]) => {
            const to = current + dir
            const canGo = 0 <= to && to < shops.length
            // aria-disabled, not disabled: a disabled button drops keyboard
            // focus the moment Next reaches the last slide.
            return (
              <button
                key={label}
                type="button"
                aria-label={label}
                aria-disabled={!canGo}
                onClick={() => canGo && go(to)}
                className={cn(
                  'inline-flex size-11 items-center justify-center rounded-full border-[1.5px] border-brand-black text-brand-black hover:bg-brand-black hover:text-white aria-disabled:cursor-default aria-disabled:border-charcoal/20 aria-disabled:text-charcoal/30 aria-disabled:hover:bg-transparent',
                  focusRing
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}

function FoundSlide({ shop, index, total }: { shop: FoundShop; index: number; total: number }) {
  const photo = resolveRemoteImage(shop.photoUrl)
  return (
    <div
      role="group"
      aria-roledescription="slide"
      aria-label={FOUND_ROW.slide(index + 1, total)}
      data-slide={index}
      data-testid="found-slide"
      className="relative h-[200px] w-[88%] shrink-0 snap-start overflow-hidden rounded-2xl bg-brand-black sm:h-[300px] lg:h-[380px] lg:w-full"
    >
      {photo && (
        <Image
          src={photo.src}
          unoptimized={photo.unoptimized}
          alt=""
          fill
          priority={index === 0}
          sizes="(max-width: 1024px) 88vw, 66vw"
          className="object-cover"
        />
      )}
      {/* The scrim: at least 90% near-black wherever there are words, so they keep 4.5:1 on any photo. */}
      <div
        className="absolute inset-0 bg-[linear-gradient(90deg,rgba(8,8,10,0.95)_0%,rgba(8,8,10,0.9)_55%,rgba(8,8,10,0)_85%)] lg:bg-[linear-gradient(90deg,rgba(8,8,10,0.95)_0%,rgba(8,8,10,0.9)_45%,rgba(8,8,10,0)_75%)]"
        aria-hidden="true"
      />
      <div className="absolute inset-y-0 left-0 flex w-[55%] flex-col justify-end gap-1 p-4 sm:p-6 lg:w-[42%] lg:p-8">
        <p className="font-subhead text-[length:var(--shop-eyebrow)] font-semibold uppercase tracking-[0.14em] text-gold" aria-hidden="true">
          {FOUND_ROW.title}
        </p>
        <h3 className="font-headline text-xl leading-tight text-white sm:text-2xl lg:text-4xl">{shop.name}</h3>
        {(shop.city || shop.line) && (
          <p className="line-clamp-2 font-body text-xs text-[#DAD8DE] sm:text-sm">
            {[shop.city, shop.line].filter(Boolean).join(' · ')}
          </p>
        )}
        <Link
          href={`/vendors/${shop.slug}`}
          aria-label={`${FOUND_ROW.visit}: ${shop.name}`}
          className={cn(
            'mt-2 inline-flex min-h-[44px] items-center self-start rounded-full bg-gold px-4 font-subhead text-xs font-semibold text-brand-black hover:bg-white sm:text-sm',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold'
          )}
        >
          {FOUND_ROW.visit}
        </Link>
      </div>
    </div>
  )
}
