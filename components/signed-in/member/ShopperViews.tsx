import Image from 'next/image'
import Link from 'next/link'

import { FOCUS_RING, TILE_RADIUS } from '@/components/account/refresh/look'
import { SaveItemButton } from '@/components/marketplace/saves/SaveItemButton'
import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { ListRow, ListRows } from '@/components/signed-in/kit/ListRow'
import { Notice } from '@/components/signed-in/kit/Notice'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill } from '@/components/signed-in/kit/StatusPill'
import { Tag } from '@/components/signed-in/kit/Tag'
import { resolveRemoteImage } from '@/lib/listings/coverImage'
import { formatCartCents } from '@/lib/marketplace/cart/build'
import { easternDate } from '@/lib/marketplace/orders/businessDays'
import { orderPath } from '@/lib/marketplace/orders/constants'
import { SAVE_COPY } from '@/lib/marketplace/productSaves'
import type { SavedItems } from '@/lib/marketplace/savedItems'
import {
  cardPrice,
  isNewItem,
  productHref,
  wayLine,
  type ShopItem,
} from '@/lib/marketplace/shopItem'

import { BTN_PRIMARY, PAGE, shortDate } from './look'
import { buyerOrderState, shopNames, type BuyerOrder } from './shopperWords'
import { ThinNote } from './ThinNote'

/**
 * Ticket 431 (Signed-In Refresh): My Orders and Saved Items on the List
 * template (board v3 list|filled, thin, empty). Shown only while
 * FEATURE_SIGNED_IN_REFRESH is on; the pages keep today's markup otherwise.
 */

function VisitTheShop({ label = 'Visit the Shop' }: { label?: string }) {
  return (
    <Link href="/marketplace" className={BTN_PRIMARY}>
      {label}
    </Link>
  )
}

export function MyOrdersView({
  orders,
  failed,
  now,
}: {
  orders: BuyerOrder[]
  failed: boolean
  now?: Date
}) {
  return (
    <div className={PAGE} data-testid="my-orders-view">
      <PageHeader
        eyebrow="My Account"
        title="My Orders"
        sub="What you bought in the Shop. Open an order for tracking, downloads, refunds, or to ask for help."
        actions={!failed && orders.length > 0 ? <VisitTheShop /> : undefined}
      />
      {failed ? (
        <Notice tone="problem" title="Your Orders Didn’t Load" alert>
          Refresh to try again.
        </Notice>
      ) : orders.length === 0 ? (
        <EmptyState
          title="No Orders Yet"
          body="When you buy something in the Shop, it shows here."
          actions={<VisitTheShop />}
        />
      ) : (
        <div data-testid="my-orders">
          <ListRows label="Your Orders">
            {orders.map((o) => {
              const state = buyerOrderState(o)
              return (
                <ListRow
                  key={o.id}
                  href={orderPath(o.public_ref)}
                  title={shopNames(o)}
                  sub={`${o.public_ref} · ${shortDate(easternDate(new Date(o.paid_at ?? o.created_at)), now)}`}
                  badge={<StatusPill status={o.status} label={state.label} kind={state.kind} />}
                  meta={formatCartCents(o.total_cents)}
                  strong
                />
              )
            })}
          </ListRows>
        </div>
      )}
    </div>
  )
}

/** Rows, not cards: the name leads, and a photo shows only when the seller has one (DR-002). */
function SavedItemRow({ item, now }: { item: ShopItem; now?: Date }) {
  const image = resolveRemoteImage(item.imageUrl)
  const price = cardPrice(item)
  return (
    <li
      data-kit="list-row"
      data-shop-card={item.kind}
      className="flex items-center gap-4 px-4 py-3 md:px-5"
    >
      {image && (
        <span
          className={`relative size-14 shrink-0 self-start overflow-hidden ${TILE_RADIUS} bg-[#ECEBEF] sm:size-[72px]`}
        >
          {/* The name is beside it, so the photo is decoration (Creative A3). */}
          <Image
            src={image.src}
            unoptimized={image.unoptimized}
            alt=""
            fill
            sizes="72px"
            className="object-cover"
          />
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1">
        <div className="flex min-w-0 flex-1 basis-40 flex-col">
          <Link
            href={productHref(item.slug)}
            className={`inline-flex min-h-11 items-center self-start break-words font-subhead text-base font-semibold text-ink underline-offset-4 hover:underline ${FOCUS_RING}`}
          >
            {item.name}
          </Link>
          <p className="font-subhead text-sm text-charcoal">
            {[item.brand, wayLine(item)].filter(Boolean).join(' · ')}
          </p>
          {isNewItem(item.createdAt, now) && (
            <p className="mt-1.5 flex">
              <Tag>New</Tag>
            </p>
          )}
        </div>
        {price && (
          <p className="flex flex-wrap items-baseline gap-x-2 font-subhead text-base font-semibold tabular-nums text-ink">
            <span>
              {price.was && <span className="sr-only">Sale Price </span>}
              {price.now}
            </span>
            {price.was && (
              <s className="text-sm font-normal text-charcoal">
                <span className="sr-only">Was </span>
                {price.was}
              </s>
            )}
          </p>
        )}
      </div>
      <SaveItemButton kind={item.kind} id={item.id} name={item.name} variant="page" />
    </li>
  )
}

export function SavedItemsView({ saved, now }: { saved: SavedItems | null; now?: Date }) {
  const count = saved?.items.length ?? 0
  return (
    <div className={PAGE} data-testid="saved-items">
      <PageHeader
        eyebrow="My Account"
        title={SAVE_COPY.title}
        sub={count > 0 ? SAVE_COPY.count(count) : undefined}
        actions={count > 0 ? <VisitTheShop label={SAVE_COPY.browse} /> : undefined}
      />
      {!saved ? (
        <div data-testid="saved-items-error">
          <Notice tone="problem" title={SAVE_COPY.loadFailed} alert>
            {SAVE_COPY.loadFailedBody}
          </Notice>
        </div>
      ) : count === 0 ? (
        <div data-testid="saved-items-empty">
          <EmptyState
            title={SAVE_COPY.emptyTitle}
            body={
              saved.gone > 0
                ? SAVE_COPY.gone(saved.gone)
                : 'Use the bookmark on a Shop item to keep it here for later.'
            }
            actions={<VisitTheShop label={SAVE_COPY.browse} />}
          />
        </div>
      ) : (
        <>
          <div data-testid="saved-items-grid">
            <ListRows label="Your Saved Items">
              {saved.items.map((item) => (
                <SavedItemRow key={`${item.kind}:${item.id}`} item={item} now={now} />
              ))}
            </ListRows>
          </div>
          {saved.gone > 0 && (
            <p className="font-body text-base text-charcoal" data-testid="saved-items-gone">
              {SAVE_COPY.gone(saved.gone)}
            </p>
          )}
          {count === 1 && saved.gone === 0 && (
            <ThinNote text="One item saved so far." href="/marketplace" label="Find Another Item" />
          )}
        </>
      )}
    </div>
  )
}
