// Track 3 (founder pick "mix of b and c", 2026-12-15): the one Shop card,
// used on Shop Home, department pages, All Products, search, the product
// page rows and the storefront. A photo that fills the card, a New badge, the
// shop name, the item name, a price row with the compare-at price struck
// through on sale, and one way-you-get-it line. A directory item shows the
// brand's store range and "Sold at Local Stores", never one price. No
// "Black-owned" badge: on The BLACQList that goes without saying. The whole
// card opens the product page, where the cart is; the bookmark saves it.

import Image from 'next/image'
import Link from 'next/link'
import { Download, MapPin, Store, Truck } from 'lucide-react'

import { SaveItemButton } from '@/components/marketplace/saves/SaveItemButton'
import { resolveRemoteImage } from '@/lib/listings/coverImage'
import { cardPrice, isNewItem, productHref, wayLine, type ShopItem } from '@/lib/marketplace/shopItem'

import { NO_PHOTO } from './copy'

/** The grid Shop cards sit in on full pages: two across on a phone, five on a wide screen. */
export const SHOP_GRID_CLASS = 'grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'

const WAY_ICON = { ships: Truck, pickup: MapPin, download: Download, stores: Store, near: MapPin } as const

export function ShopItemCard({ item, now }: { item: ShopItem; now?: Date }) {
  const image = resolveRemoteImage(item.imageUrl)
  const price = cardPrice(item)
  const fresh = isNewItem(item.createdAt, now)
  const Way = WAY_ICON[item.how.kind]
  return (
    <article
      data-shop-card={item.kind}
      data-sale={price?.was ? 'true' : undefined}
      className="group relative flex min-w-0 flex-col gap-2 rounded-xl has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-4 has-[a:focus-visible]:outline-amber"
    >
      <div className="relative aspect-square overflow-hidden rounded-xl bg-[var(--shop-inset)]">
        {image ? (
          <Image
            src={image.src}
            unoptimized={image.unoptimized}
            alt=""
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.04] motion-reduce:transition-none"
          />
        ) : (
          // Ticket 404: a sand card with the first letter, never a grey box.
          <div data-testid="shop-card-no-photo" className="flex h-full w-full flex-col items-center justify-center gap-1">
            <span className="font-headline text-5xl leading-none text-charcoal/40" aria-hidden="true">
              {item.name.trim().charAt(0).toUpperCase()}
            </span>
            <span className="font-body text-xs font-semibold text-charcoal">{NO_PHOTO}</span>
          </div>
        )}
        {fresh && (
          <span
            data-testid="shop-card-new"
            className="absolute left-2 top-2 rounded-full bg-brand-black px-2 py-0.5 font-body text-[length:var(--shop-badge)] font-bold tracking-wide text-white"
          >
            New
          </span>
        )}
        {/* Track 3d: Save Products. Above the card link, so a tap saves rather than opens. */}
        <SaveItemButton kind={item.kind} id={item.id} name={item.name} />
      </div>
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="truncate font-body text-xs text-charcoal-soft">{item.brand}</p>
        <h3 className="font-body text-sm font-semibold leading-snug text-brand-black">
          <Link
            href={productHref(item.slug)}
            className="line-clamp-2 after:absolute after:inset-0 after:rounded-xl hover:text-amber focus-visible:outline-none"
          >
            {item.name}
          </Link>
        </h3>
        {price && (
          <p className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 font-body tabular-nums">
            <span className={price.was ? 'text-[15px] font-bold text-amber' : 'text-[15px] font-bold text-brand-black'}>
              {price.was && <span className="sr-only">Sale Price </span>}
              {price.now}
            </span>
            {price.was && (
              <s className="text-xs text-charcoal-soft">
                <span className="sr-only">Was </span>
                {price.was}
              </s>
            )}
          </p>
        )}
        <p className="mt-0.5 flex min-w-0 items-center gap-1.5 font-body text-xs font-medium text-charcoal">
          <Way className="size-3.5 shrink-0 text-amber" aria-hidden="true" />
          <span className="truncate">{wayLine(item)}</span>
        </p>
      </div>
    </article>
  )
}
