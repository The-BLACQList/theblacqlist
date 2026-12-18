import Link from 'next/link'

import { ShopItemCard } from '@/components/marketplace/home/ShopItemCard'
import { AwayNote } from '@/components/marketplace/storefront/AwayNote'
import type { UnavailablePage } from '@/lib/marketplace/productPage'

import { UNAVAILABLE_COPY as COPY } from './copy'

// Ticket 217 (amended 2026-11-13): a seller item that was approved once but
// can't be bought now (sold out, hidden, the seller paused). A 200 with
// noindex, never a 404, so a shared link still lands somewhere useful: up to
// six more from the same shop.

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'

export function UnavailableProduct({ page }: { page: UnavailablePage }) {
  return (
    <div className="min-h-[60vh] bg-cream" data-testid="product-unavailable">
      <div className="mx-auto max-w-6xl px-4 py-10 md:px-6 lg:px-8">
        <section className="max-w-xl">
          <h1 className="font-headline text-3xl text-brand-black">{page.away ? COPY.awayTitle : COPY.title}</h1>
          <p className="mt-2 font-body text-base text-charcoal">{COPY.body(page.name, page.shop.name)}</p>
          {page.away && <AwayNote shopName={page.shop.name} note={page.away} testId="product-away" footer={false} className="mt-5" />}
          <div className="mt-5 flex flex-wrap gap-3">
            {page.shop.slug && (
              <Link
                href={`/vendors/${page.shop.slug}`}
                className={`inline-flex min-h-[44px] items-center rounded-full bg-brand-black px-6 font-subhead text-sm font-bold text-white hover:bg-charcoal ${focusRing}`}
              >
                {COPY.visit(page.shop.name)}
              </Link>
            )}
            <Link
              href="/marketplace"
              className={`inline-flex min-h-[44px] items-center rounded-full bg-white px-6 font-subhead text-sm font-bold text-brand-black ring-1 ring-charcoal/20 hover:ring-charcoal/40 ${focusRing}`}
            >
              {COPY.browse}
            </Link>
          </div>
        </section>

        {page.more.length > 0 && (
          <section aria-labelledby="more-from-shop" className="mt-12" data-testid="more-from-shop">
            <h2 id="more-from-shop" className="font-headline text-2xl text-brand-black">
              {COPY.more(page.shop.name)}
            </h2>
            <ul className="mt-5 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-6">
              {page.more.map((item) => (
                <li key={item.id} className="min-w-0">
                  <ShopItemCard item={item} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
}
