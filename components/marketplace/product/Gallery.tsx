'use client'

import Image from 'next/image'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Package, X } from 'lucide-react'

import type { ResolvedRemoteImage } from '@/lib/listings/coverImage'

import { HERO_COPY } from './copy'

// Ticket 217, rebuilt for Track 3c (founder pick "mix of b and c",
// 2026-12-15). The loader has already ordered the photos (Main, Real, Styled)
// and dropped any a physical item may not show.
//   * Phone: a full-width track you swipe, with a 1 / 3 counter.
//   * Computer: the same track, with thumbnails to jump between photos.
//   * Either: tap a photo for the full-size viewer. Esc closes it, the arrow
//     keys move between photos, and focus goes back to the photo you opened.
// No new library: CSS scroll snap does the swiping.

export interface GalleryPhoto {
  image: ResolvedRemoteImage
  alt: string
}

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'
const roundButton = `inline-flex size-11 items-center justify-center rounded-full bg-white/95 text-brand-black shadow-sm ring-1 ring-charcoal/10 hover:bg-white ${focusRing}`

export function Gallery({ photos, name }: { photos: GalleryPhoto[]; name: string }) {
  const [index, setIndex] = useState(0)
  const [viewing, setViewing] = useState<number | null>(null)
  const track = useRef<HTMLDivElement>(null)
  const count = photos.length

  const goTo = useCallback((i: number) => {
    const el = track.current
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollTo({ left: i * el.clientWidth, behavior: reduce ? 'auto' : 'smooth' })
    setIndex(i)
  }, [])

  const onScroll = () => {
    const el = track.current
    if (!el || el.clientWidth === 0) return
    const i = Math.round(el.scrollLeft / el.clientWidth)
    if (i !== index && i >= 0 && i < count) setIndex(i)
  }

  // Back on the page at the photo last seen, with focus on it.
  const close = useCallback(() => {
    const v = viewing
    setViewing(null)
    if (v === null) return
    if (v !== index) goTo(v)
    const target = track.current?.children[v] as HTMLElement | undefined
    target?.focus({ preventScroll: true })
  }, [goTo, index, viewing])

  if (count === 0) {
    return (
      <div data-testid="product-gallery" className="min-w-0">
        <div className="flex aspect-square items-center justify-center rounded-2xl bg-[var(--shop-inset)]">
          <Package className="size-12 text-charcoal/20 md:size-16" aria-hidden="true" />
        </div>
      </div>
    )
  }

  return (
    <div data-testid="product-gallery" className="min-w-0">
      <div className="relative">
        <div
          ref={track}
          onScroll={onScroll}
          className="flex snap-x snap-mandatory overflow-x-auto rounded-2xl bg-[var(--shop-inset)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          aria-label={HERO_COPY.gallery}
          role="region"
        >
          {photos.map((p, i) => (
            <button
              key={`${p.image.src}:${i}`}
              type="button"
              onClick={() => setViewing(i)}
              aria-label={HERO_COPY.openPhoto(i + 1, count)}
              className={`relative aspect-square w-full shrink-0 snap-center cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber`}
            >
              <Image
                src={p.image.src}
                unoptimized={p.image.unoptimized}
                alt={p.alt || name}
                fill
                priority={i === 0}
                sizes="(max-width: 768px) 100vw, 55vw"
                className="object-contain"
              />
            </button>
          ))}
        </div>
        {count > 1 && (
          <>
            <p
              className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-brand-black/75 px-2.5 py-1 font-body text-xs font-semibold tabular-nums text-white"
              aria-live="polite"
            >
              {HERO_COPY.photoCount(index + 1, count)}
            </p>
            <div className="pointer-events-none absolute inset-y-0 left-2 right-2 hidden items-center justify-between md:flex">
              <button
                type="button"
                onClick={() => goTo(Math.max(0, index - 1))}
                disabled={index === 0}
                aria-label={HERO_COPY.previous}
                className={`${roundButton} pointer-events-auto disabled:opacity-0`}
              >
                <ChevronLeft className="size-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => goTo(Math.min(count - 1, index + 1))}
                disabled={index === count - 1}
                aria-label={HERO_COPY.next}
                className={`${roundButton} pointer-events-auto disabled:opacity-0`}
              >
                <ChevronRight className="size-5" aria-hidden="true" />
              </button>
            </div>
          </>
        )}
      </div>
      {count > 1 && (
        <ul
          aria-label={HERO_COPY.gallery}
          className="mt-3 hidden gap-2 overflow-x-auto pb-1 md:flex"
        >
          {photos.map((p, i) => (
            <li key={`${p.image.src}:${i}`} className="shrink-0">
              <button
                type="button"
                onClick={() => goTo(i)}
                aria-label={HERO_COPY.showPhoto(i + 1, count)}
                aria-current={i === index ? 'true' : undefined}
                className={`relative block size-[72px] overflow-hidden rounded-xl bg-[var(--shop-inset)] ${
                  i === index
                    ? 'ring-2 ring-brand-black'
                    : 'ring-1 ring-charcoal/10 hover:ring-charcoal/30'
                } ${focusRing}`}
              >
                <Image
                  src={p.image.src}
                  unoptimized={p.image.unoptimized}
                  alt=""
                  fill
                  sizes="72px"
                  className="object-contain p-1"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
      {viewing !== null && (
        <Viewer photos={photos} name={name} start={viewing} onMove={setViewing} onClose={close} />
      )}
    </div>
  )
}

function Viewer({
  photos,
  name,
  start,
  onMove,
  onClose,
}: {
  photos: GalleryPhoto[]
  name: string
  start: number
  onMove: (i: number) => void
  onClose: () => void
}) {
  const closeButton = useRef<HTMLButtonElement>(null)
  const count = photos.length
  const shown = photos[start] ?? photos[0]

  useEffect(() => {
    closeButton.current?.focus()
    const body = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = body
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowLeft' && start > 0) onMove(start - 1)
      else if (e.key === 'ArrowRight' && start < count - 1) onMove(start + 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [count, onClose, onMove, start])

  if (!shown) return null
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={HERO_COPY.viewer}
      className="fixed inset-0 z-50 flex flex-col bg-brand-black"
      data-testid="photo-viewer"
      onKeyDown={(e) => {
        // Keep Tab inside the viewer.
        if (e.key !== 'Tab') return
        const items = e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not([disabled])')
        const first = items[0]
        const last = items[items.length - 1]
        if (!first || !last) return
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }}
    >
      <div className="flex items-center justify-between px-4 py-3 text-white">
        <p className="font-body text-sm font-semibold tabular-nums">
          {count > 1 ? HERO_COPY.photoCount(start + 1, count) : name}
        </p>
        <button
          ref={closeButton}
          type="button"
          onClick={onClose}
          aria-label={HERO_COPY.close}
          className={roundButton}
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      <div className="relative flex-1" onClick={onClose}>
        <Image
          src={shown.image.src}
          unoptimized={shown.image.unoptimized}
          alt={shown.alt || name}
          fill
          sizes="100vw"
          className="object-contain p-2 md:p-8"
          onClick={(e) => e.stopPropagation()}
        />
      </div>
      {count > 1 && (
        <div
          className="flex items-center justify-center gap-4 px-4 py-4"
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            onClick={() => onMove(start - 1)}
            disabled={start === 0}
            aria-label={HERO_COPY.previous}
            className={`${roundButton} disabled:opacity-40`}
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onMove(start + 1)}
            disabled={start === count - 1}
            aria-label={HERO_COPY.next}
            className={`${roundButton} disabled:opacity-40`}
          >
            <ChevronRight className="size-5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  )
}
