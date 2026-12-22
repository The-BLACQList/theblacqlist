import Link from 'next/link'
import { ChevronRight, ExternalLink, Plus } from 'lucide-react'
import type { ReactNode } from 'react'

import { FOCUS_RING } from '@/components/account/refresh/look'
import { CopyShopLink } from '@/components/marketplace/sell/CopyShopLink'
import { Notice } from '@/components/signed-in/kit/Notice'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { BLOCK, BLOCK_TITLE } from '@/components/signed-in/owner/OwnerHome'
import { PageChips } from '@/components/signed-in/shop/PageChips'
import { SeePayoutsForm } from '@/components/signed-in/shop/SellForms'
import { SetupProgress } from '@/components/signed-in/shop/SetupProgress'
import { BTN_PRIMARY, BTN_SECONDARY, TEXT_LINK } from '@/components/signed-in/shop/buttons'
import { PAGE } from '@/components/signed-in/member/look'
import { formatCartCents } from '@/lib/marketplace/cart/build'
import {
  PAYOUT_STATE_LABELS,
  type attentionItems,
  type payoutState,
} from '@/lib/marketplace/sellerShopHome'

/**
 * Ticket 430: Shop Home in the new look. The page still reads everything; this
 * only draws it. A number that would be 0 is said in words instead (rule 40),
 * and Add Product steps back to Secondary while the setup card holds the one
 * thing to do (rule 11).
 */

const TILE = 'flex min-w-0 flex-col gap-1 rounded-2xl border border-[#E7E6EB] bg-white p-5'
const TILE_LABEL = 'font-subhead text-sm text-charcoal'
const NUMBER =
  'font-headline text-[30px] font-medium leading-[1.05] text-ink tabular-nums md:text-[36px]'
const WORDS = 'font-headline text-[20px] font-medium leading-[1.25] text-ink'
const LIST = 'overflow-hidden rounded-2xl border border-[#E7E6EB] bg-white'
const ROW = `group flex min-h-16 items-center gap-4 px-5 py-3 hover:bg-[#F4F4F7] md:px-6 ${FOCUS_RING}`

export function ShopHomeView({
  chosen,
  pages,
  setup,
  vacation,
  storefront,
  toShip,
  shipLine,
  sales,
  payout,
  upcomingCents,
  attention,
  products,
}: {
  chosen: { id: string; name: string }
  pages: { id: string; name: string }[]
  /** Null once every step is done. */
  setup: { done: number; total: number; next: string | null } | null
  vacation: boolean
  /** Null until the Shop is open to shoppers and the page has an address. */
  storefront: string | null
  toShip: number
  shipLine: string | null
  sales: { cents: number; orders: number }
  payout: ReturnType<typeof payoutState>
  upcomingCents: number
  attention: ReturnType<typeof attentionItems>
  products: { live: number; inReview: number; drafts: number }
}) {
  const counts = [
    ['Live', products.live],
    ['In Review', products.inReview],
    [products.drafts === 1 ? 'Draft' : 'Drafts', products.drafts],
  ].filter(([, n]) => n !== 0)
  const shopLink = (testId: string, label: string) =>
    storefront && (
      <Link
        href={storefront}
        target="_blank"
        rel="noopener noreferrer"
        className={BTN_SECONDARY}
        data-testid={testId}
      >
        <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
        {label}
      </Link>
    )
  return (
    <div className={PAGE} data-testid="shop-home">
      <PageHeader
        eyebrow="My Business"
        title="Shop Home"
        sub={chosen.name}
        actions={
          <div className="flex flex-wrap gap-3" data-testid="shop-header-actions">
            {shopLink('shop-view-storefront', 'View Your Shop')}
            {storefront && <CopyShopLink path={storefront} className={BTN_SECONDARY} />}
            <Link
              href={`/dashboard/products/new?listing=${chosen.id}`}
              className={setup ? BTN_SECONDARY : BTN_PRIMARY}
              data-testid="shop-add-product"
            >
              <Plus className="size-4 shrink-0" aria-hidden="true" />
              Add Product
            </Link>
          </div>
        }
      />
      <PageChips
        pages={pages}
        currentId={chosen.id}
        hrefFor={(id) => `/dashboard/shop?listing=${id}`}
        testId="shop-page-chooser"
      />
      {!storefront && (
        <div data-testid="shop-storefront-waits">
          <Notice>
            Your storefront goes live when the Shop opens to shoppers. Approved products show there
            first.
          </Notice>
        </div>
      )}

      {vacation && (
        <section aria-label="Vacation Mode" data-testid="shop-vacation-card">
          <Notice
            title="Vacation Mode Is On"
            action={
              <>
                {shopLink('shop-vacation-see-shop', 'See Your Shop')}
                <Link
                  href={`/dashboard/shop/settings?listing=${chosen.id}#vacation`}
                  className={BTN_SECONDARY}
                >
                  Turn It Off
                </Link>
              </>
            }
          >
            Shoppers can&apos;t buy your items until you turn it off.
          </Notice>
        </section>
      )}

      {setup && (
        <section
          className={`${BLOCK} grid gap-4`}
          aria-labelledby="shop-setup-heading"
          data-testid="shop-setup-card"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 id="shop-setup-heading" className={BLOCK_TITLE}>
              Finish Your Shop Setup
            </h2>
            <p className="font-subhead text-sm font-semibold text-ink">
              {setup.done} of {setup.total} Done
            </p>
          </div>
          <SetupProgress label="Shop Setup" done={setup.done} total={setup.total} />
          <div className="flex flex-wrap items-center justify-between gap-4">
            {setup.next && (
              <p className="font-body text-base text-charcoal">
                Next: <span className="font-semibold text-ink">{setup.next}</span>
              </p>
            )}
            <Link href={`/dashboard/sell?listing=${chosen.id}`} className={BTN_PRIMARY}>
              Continue Setup
            </Link>
          </div>
        </section>
      )}

      <div className="grid gap-3 md:grid-cols-3 md:gap-4">
        <TileLink
          href={`/dashboard/orders?listing=${chosen.id}`}
          testId="shop-tile-to-ship"
          label="Orders to Ship"
          count={toShip}
        >
          {toShip > 0 ? (
            <>
              <span className={NUMBER}>{toShip}</span>
              {shipLine && <span className="font-body text-base text-charcoal">{shipLine}</span>}
            </>
          ) : (
            <span className={WORDS}>Nothing to Ship Right Now</span>
          )}
        </TileLink>
        <TileLink
          href={`/dashboard/orders?listing=${chosen.id}&tab=shipped`}
          testId="shop-tile-sales"
          label="Sales This Week"
        >
          {sales.orders > 0 ? (
            <>
              <span className={NUMBER}>{formatCartCents(sales.cents)}</span>
              <span className="font-body text-base text-charcoal">
                {sales.orders} {sales.orders === 1 ? 'Order' : 'Orders'} in the Last 7 Days
              </span>
            </>
          ) : (
            <span className={WORDS}>No Sales in the Last 7 Days</span>
          )}
        </TileLink>
        <div className={TILE} data-testid="shop-tile-payouts" data-payout-state={payout}>
          <p className={TILE_LABEL}>Payouts</p>
          <p className={WORDS}>{PAYOUT_STATE_LABELS[payout]}</p>
          <p className="font-body text-base text-charcoal">
            {payout === 'on'
              ? upcomingCents > 0
                ? `${formatCartCents(upcomingCents)} Coming to You · Weekly, on Mondays`
                : 'Weekly, on Mondays'
              : payout === 'checking'
                ? 'This usually takes a few minutes.'
                : 'Set up payouts in Shop Setup.'}
          </p>
          <div className="mt-2">
            {payout === 'on' ? (
              <SeePayoutsForm listingId={chosen.id} />
            ) : (
              <Link href={`/dashboard/sell?listing=${chosen.id}`} className={TEXT_LINK}>
                Go to Shop Setup
              </Link>
            )}
          </div>
        </div>
      </div>

      <section
        className={LIST}
        aria-labelledby="shop-attention-heading"
        data-testid="shop-attention"
      >
        <h2
          id="shop-attention-heading"
          className={`border-b border-[#E7E6EB] px-5 py-4 md:px-6 ${BLOCK_TITLE}`}
        >
          Needs Attention
        </h2>
        {attention.length === 0 ? (
          <div className="grid gap-1 px-5 py-5 md:px-6">
            <p className="font-subhead text-base font-semibold text-ink">
              Nothing Needs You Right Now
            </p>
            <p className="font-body text-base text-charcoal">
              Stock, drafts and review notes show here when there is something to do.
            </p>
          </div>
        ) : (
          <ul className="m-0 list-none divide-y divide-[#E7E6EB] p-0">
            {attention.map((item) => (
              <li key={item.key}>
                <Link href={item.href} className={ROW} data-testid={`shop-attention-${item.key}`}>
                  <RowWords label={item.label} detail={item.detail} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={LIST} aria-labelledby="shop-manage-heading">
        <h2
          id="shop-manage-heading"
          className={`border-b border-[#E7E6EB] px-5 py-4 md:px-6 ${BLOCK_TITLE}`}
        >
          Manage Your Shop
        </h2>
        <ul className="m-0 list-none divide-y divide-[#E7E6EB] p-0">
          <li data-testid="shop-products-summary">
            <Link href="/dashboard/products" className={ROW}>
              <RowWords
                label="Your Products"
                detail={
                  counts.length
                    ? counts.map(([label, n]) => `${n} ${label}`).join(' · ')
                    : 'No products yet'
                }
              />
            </Link>
          </li>
          <li>
            <Link
              href={`/dashboard/shop/settings?listing=${chosen.id}`}
              className={ROW}
              data-testid="shop-settings-link"
            >
              <RowWords label="Shop Settings" detail="Shipping, returns, logo and Vacation Mode" />
            </Link>
          </li>
        </ul>
      </section>
    </div>
  )
}

function RowWords({ label, detail }: { label: string; detail: string }) {
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block font-subhead text-base font-semibold text-ink underline-offset-4 group-hover:underline">
          {label}
        </span>
        <span className="block font-body text-sm text-charcoal">{detail}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-charcoal" aria-hidden="true" />
    </>
  )
}

function TileLink({
  href,
  testId,
  label,
  count,
  children,
}: {
  href: string
  testId: string
  label: string
  count?: number
  children: ReactNode
}) {
  return (
    <Link
      href={href}
      className={`${TILE} group hover:border-[#85838A] ${FOCUS_RING}`}
      data-testid={testId}
      data-count={count}
    >
      <span className={`flex items-center justify-between gap-2 ${TILE_LABEL}`}>
        {label}
        <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
      </span>
      {children}
    </Link>
  )
}
