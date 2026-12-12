'use client'

import Image from 'next/image'
import { useState } from 'react'
import { Package } from 'lucide-react'

import type { ResolvedRemoteImage } from '@/lib/listings/coverImage'

import { HERO_COPY } from './copy'

// Ticket 217: the product photos. The loader has already ordered them (Main,
// Real, Styled) and dropped any a physical item may not show. One large photo
// and a row of thumbnails; on a phone the photo sits beside the title.

export interface GalleryPhoto {
  image: ResolvedRemoteImage
  alt: string
}

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'

export function Gallery({ photos, name }: { photos: GalleryPhoto[]; name: string }) {
  const [index, setIndex] = useState(0)
  const shown = photos[index] ?? photos[0]

  return (
    <div data-testid="product-gallery" className="min-w-0">
      <div className="relative aspect-square overflow-hidden rounded-2xl bg-[#f5f5f7]">
        {shown ? (
          <Image
            src={shown.image.src}
            unoptimized={shown.image.unoptimized}
            alt={shown.alt || name}
            fill
            priority
            sizes="(max-width: 768px) 112px, 50vw"
            className="object-contain p-2 md:p-6"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Package className="size-10 text-charcoal/20 md:size-16" aria-hidden="true" />
          </div>
        )}
      </div>
      {photos.length > 1 && (
        <ul aria-label={HERO_COPY.gallery} className="mt-2 flex gap-2 overflow-x-auto pb-1 md:mt-3">
          {photos.map((p, i) => (
            <li key={`${p.image.src}:${i}`} className="shrink-0">
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={HERO_COPY.showPhoto(i + 1, photos.length)}
                aria-current={i === index ? 'true' : undefined}
                className={`relative block size-10 overflow-hidden rounded-lg bg-[#f5f5f7] md:size-16 ${
                  i === index ? 'ring-2 ring-brand-black' : 'ring-1 ring-charcoal/10'
                } ${focusRing}`}
              >
                <Image src={p.image.src} unoptimized={p.image.unoptimized} alt="" fill sizes="64px" className="object-contain p-1" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
