// Ticket 215: a Shops to Know card. The page's banner and logo, its name, the
// city and how many items it has for sale now. The whole card opens the shop.

import Image from 'next/image'
import Link from 'next/link'

import { resolveRemoteImage } from '@/lib/listings/coverImage'
import type { ShopTile } from '@/lib/marketplace/shopHome'

export const OPENING_SOON = 'Opening Soon'

export function itemCountLabel(n: number): string {
  if (n <= 0) return OPENING_SOON
  return n === 1 ? '1 Item' : `${n} Items`
}

/** `heading` lets a page whose card titles sit right under its h1 use h2. */
export function ShopTileCard({ shop, heading: Heading = 'h3' }: { shop: ShopTile; heading?: 'h2' | 'h3' }) {
  const cover = resolveRemoteImage(shop.coverUrl)
  const logo = resolveRemoteImage(shop.logoUrl)
  return (
    <article className="relative flex flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-charcoal/10 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-amber">
      <div className="relative h-24 bg-[#ebe6e0]">
        {cover && (
          <Image src={cover.src} unoptimized={cover.unoptimized} alt="" fill sizes="(max-width: 1024px) 50vw, 33vw" className="object-cover" />
        )}
      </div>
      <div className="flex flex-col gap-1 px-4 pb-4">
        <div className="relative -mt-7 size-14 overflow-hidden rounded-xl bg-white ring-4 ring-white">
          {logo ? (
            <Image src={logo.src} unoptimized={logo.unoptimized} alt="" fill sizes="56px" className="object-cover" />
          ) : (
            <span aria-hidden="true" className="flex h-full w-full items-center justify-center bg-brand-black font-headline text-xl text-gold">
              {shop.name.slice(0, 1).toUpperCase()}
            </span>
          )}
        </div>
        <Heading className="mt-1 font-headline text-base text-brand-black">
          <Link href={`/vendors/${shop.slug}`} className="after:absolute after:inset-0 hover:text-amber focus-visible:outline-none">
            {shop.name}
          </Link>
        </Heading>
        <p className="font-body text-xs text-charcoal-soft">
          {shop.city ? `${shop.city} · ` : ''}
          <span className="tabular-nums">{itemCountLabel(shop.itemCount)}</span>
        </p>
        <p aria-hidden="true" className="pt-1 font-body text-sm font-semibold text-amber">
          Visit Shop
        </p>
      </div>
    </article>
  )
}
