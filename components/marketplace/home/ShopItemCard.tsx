// Ticket 215: one Shop card. A cutout image, the department chip, the name,
// "Made by {brand} · {city}" and one how-you-get-it line. A directory item only
// ever shows the brand's range with "at stores". No "Black-owned" badge: on
// The BLACQList that goes without saying. No Add to Cart in v1 either; the
// whole card opens the product page, where the cart is.

import Image from 'next/image'
import Link from 'next/link'
import { Package } from 'lucide-react'

import { resolveRemoteImage } from '@/lib/listings/coverImage'
import { departmentLabel, howLine, madeByLine, productHref, type ShopItem } from '@/lib/marketplace/shopItem'

/** `showDepartment` is off on a department page (216), where every card shares one. */
export function ShopItemCard({ item, showDepartment = true }: { item: ShopItem; showDepartment?: boolean }) {
  const image = resolveRemoteImage(item.imageUrl)
  const dept = showDepartment ? departmentLabel(item.department) : null
  return (
    <article
      data-shop-card={item.kind}
      className="group relative flex min-w-0 flex-col gap-1.5 rounded-2xl has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-4 has-[a:focus-visible]:outline-amber"
    >
      <div className="relative aspect-square overflow-hidden rounded-2xl bg-[#f5f5f7]">
        {image ? (
          <Image
            src={image.src}
            unoptimized={image.unoptimized}
            alt=""
            fill
            sizes="(max-width: 768px) 50vw, (max-width: 1024px) 25vw, 20vw"
            className="object-contain p-3 transition-transform duration-200 group-hover:scale-[1.03] motion-reduce:transition-none"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Package className="size-10 text-charcoal/20" aria-hidden="true" />
          </div>
        )}
      </div>
      {dept && (
        <p className="mt-1 self-start rounded-full bg-[#f5f5f7] px-2.5 py-1 font-body text-[11px] font-medium text-charcoal">
          {dept}
        </p>
      )}
      <h3 className={`${dept ? '' : 'mt-1 '}font-body text-sm font-medium leading-snug text-brand-black`}>
        <Link
          href={productHref(item.slug)}
          className="line-clamp-2 after:absolute after:inset-0 after:rounded-2xl hover:text-amber focus-visible:outline-none"
        >
          {item.name}
        </Link>
      </h3>
      <p className="truncate font-body text-xs text-charcoal-soft">{madeByLine(item.brand, item.city)}</p>
      <p className="font-body text-sm font-semibold tabular-nums text-brand-black">{howLine(item.how)}</p>
    </article>
  )
}
