// Ticket 404: the priced side list with Found This Week: under it on a phone,
// beside it from 1024px. The featured department's first three items: photo,
// name and price on one line, shop, and Ships By for an item that ships. The
// price sits on the row's first line so a phone sees one above the fold.
// Without the carousel it takes the full width, three across from 1024px.

import Image from 'next/image'
import Link from 'next/link'

import { resolveRemoteImage } from '@/lib/listings/coverImage'
import { cardPrice, productHref, wayLine, type ShopItem } from '@/lib/marketplace/shopItem'
import { cn } from '@/lib/utils'

import { FOUND_ROW, NO_PHOTO } from './copy'

export function FoundSideList({
  items,
  shipsBy,
  moreHref,
  wide,
  className,
}: {
  items: ShopItem[]
  shipsBy: Record<string, string>
  moreHref: string
  /** No carousel beside it: the rows run three across from 1024px. */
  wide: boolean
  className?: string
}) {
  if (items.length === 0) return null
  return (
    <section aria-labelledby="found-side-list" data-testid="found-side-list" className={cn('flex min-w-0 flex-col gap-2 lg:gap-3', className)}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="found-side-list" className="font-headline text-xl text-brand-black">
          {FOUND_ROW.sideTitle}
        </h2>
        <Link
          href={moreHref}
          aria-label={`See More: ${FOUND_ROW.sideTitle}`}
          className="-my-2 inline-flex min-h-[44px] shrink-0 items-center rounded-md px-1 font-body text-sm font-semibold text-amber hover:text-brand-black focus-visible:outline-2 focus-visible:outline-amber"
        >
          See More
        </Link>
      </div>
      <ul className={cn('grid gap-2 lg:gap-3', wide && 'lg:grid-cols-3')}>
        {items.map((item) => (
          <SideRow key={item.id} item={item} shipsBy={shipsBy[item.id]} />
        ))}
      </ul>
    </section>
  )
}

function SideRow({ item, shipsBy }: { item: ShopItem; shipsBy?: string }) {
  const image = resolveRemoteImage(item.imageUrl)
  const price = cardPrice(item)
  return (
    <li
      data-testid="found-side-row"
      className="relative flex min-w-0 items-center gap-3 rounded-xl bg-white p-2 lg:p-2.5 ring-1 ring-charcoal/10 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-amber"
    >
      <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-[var(--shop-inset)] lg:size-[84px]">
        {image ? (
          <Image src={image.src} unoptimized={image.unoptimized} alt="" fill sizes="(max-width: 1024px) 64px, 84px" className="object-cover" />
        ) : (
          <span className="flex h-full w-full items-center justify-center px-1 text-center font-body text-[10px] font-semibold leading-tight text-charcoal" aria-hidden="true">
            {NO_PHOTO}
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 font-body text-sm font-semibold leading-snug text-brand-black">
            <Link href={productHref(item.slug)} className="line-clamp-2 after:absolute after:inset-0 hover:text-amber focus-visible:outline-none">
              {item.name}
            </Link>
          </h3>
          {price && (
            <p className="shrink-0 font-body text-[15px] font-bold leading-snug tabular-nums text-brand-black">
              {price.was && <span className="sr-only">Sale Price </span>}
              {price.now}
            </p>
          )}
        </div>
        <p className="truncate font-body text-xs text-charcoal-soft">{[item.brand, item.city].filter(Boolean).join(' · ')}</p>
        <p className="truncate font-body text-xs font-medium text-charcoal">{shipsBy ?? wayLine(item)}</p>
      </div>
    </li>
  )
}
