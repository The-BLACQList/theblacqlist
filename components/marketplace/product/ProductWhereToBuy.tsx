'use client'

import { useId, useRef, useState } from 'react'
import { AlertTriangle, Download, ExternalLink, LocateFixed, MapPin, Navigation, Store, Truck } from 'lucide-react'

import { NEAR_COPY } from '@/components/marketplace/department/copy'
import { roundCoord } from '@/lib/listings/location-params'
import { directionsUrl } from '@/lib/listings/directions'
import { openMyStoresSheet, useMyStores } from '@/lib/marketplace/myStores/client'
import {
  askToCarryNote,
  buildStoreRows,
  canMeasure,
  defaultTab,
  distanceText,
  nextTab,
  rowFreshness,
  stockistMeta,
  storeLine,
  tabLabel,
  WHERE_TABS,
  type Distance,
  type NearbyRow,
  type Origin,
  type PageOnlineStore,
  type PagePlace,
  type PageStockist,
  type PickedPlace,
  type WhereTab,
} from '@/lib/marketplace/productPageShared'
import { FRESHNESS_LABEL } from '@/lib/marketplace/stockistFreshness'

import { countClick } from './countClick'
import { BUY_COPY, WHERE_COPY } from './copy'
import { ProductMap } from '@/components/marketplace/map/ProductMap'
import type { MapStore } from '@/lib/marketplace/map/storeMap'
import { SuggestStoreButton } from './SuggestStoreButton'

// =============================================================================
// Ticket 217: Where to Buy. Three tabs (arrow keys, Home and End move between
// them): Your Stores, Other Stores Near You and Online.
//
//   * Your Stores: the shopper's picked stores (214). A picked store that
//     stocks it shows its row; one that doesn't gets a dashed icon and Ask
//     {store} to Carry It, a note to share or copy. Nothing is stored.
//   * Nearby: other stockists within 25 miles of the shopper (Use My
//     Location) or of their nearest picked store, nearest first. A seller
//     item with pickup puts its shop first.
//   * Online: a directory item's online stockists, each opened as is and
//     counted (no affiliate parameters). A seller item's Online is its own
//     shop on The BLACQList, never a third-party site.
//
// The tab opens on Online for a seller item, and for a directory item on Your
// Stores, or Online when no stores are picked. It is chosen once the picks
// load and never changes after the shopper taps a tab.
// =============================================================================

export interface SellerOnline {
  shopName: string
  priceText: string | null
  digital: boolean
  ships: boolean
}

export interface ProductWhereToBuyProps {
  kind: 'seller' | 'directory'
  productId: string
  productSlug: string
  productName: string
  /** The brand for a directory item, the shop for a seller item. */
  brandName: string
  pageUrl: string
  stockists: PageStockist[]
  online: PageOnlineStore[]
  seller: SellerOnline | null
  pickup: PagePlace | null
  /** The product's first photo, for the store sheet (406). */
  photo?: string | null
}

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'
const smallButton = `inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 font-subhead text-xs font-semibold ${focusRing}`

type NearState = 'idle' | 'locating' | 'denied' | 'unavailable' | 'unsupported'
type SendState = 'sending' | 'done' | 'failed'

function toPicked(stores: ReturnType<typeof useMyStores>['stores']): PickedPlace[] {
  return stores.map((s) => ({ id: s.id, name: s.name, address: s.address, city: s.city, state: s.state, lat: s.lat, lng: s.lng }))
}

/** A store on the product map (406), with this product as its one item. */
function mapStoreOf(
  place: PagePlace,
  item: { id: string; name: string; photo: string | null; priceText: string | null },
  stockist: PageStockist | null,
  distance: Distance | null
): MapStore {
  return {
    id: place.id,
    name: place.name,
    street: place.street,
    city: place.city,
    state: place.state,
    zip: place.zip,
    lat: place.lat,
    lng: place.lng,
    distanceMi: distance?.miles ?? null,
    items: [
      {
        ...item,
        href: null,
        variantId: null,
        brandUpdatedAt: stockist?.brandUpdatedAt ?? null,
        reportedAt: stockist?.reportedAt ?? null,
        pickup: stockist === null,
      },
    ],
  }
}

// ─── Rows ────────────────────────────────────────────────────────────────────

function StockistRow({
  stockist,
  distance,
  report,
  onReport,
}: {
  stockist: PageStockist
  distance: Distance | null
  report: SendState | undefined
  onReport: (id: string) => void
}) {
  const fresh = rowFreshness(stockist)
  const directions = directionsUrl(stockist.store)
  const warn = fresh !== 'current'
  return (
    <li
      data-testid="store-row"
      data-freshness={fresh}
      className={`flex flex-col gap-2 rounded-xl bg-white p-4 ring-1 ${warn ? 'ring-amber/60' : 'ring-charcoal/10'}`}
    >
      <div className="flex items-start gap-3">
        <Store className="mt-0.5 size-5 shrink-0 text-brand-black" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-subhead text-sm font-semibold text-brand-black">{storeLine(stockist.store)}</p>
          <p className="font-body text-xs text-charcoal-soft">{stockistMeta(stockist, distance)}</p>
          {warn && (
            <p className="mt-1 inline-flex items-center gap-1 font-body text-xs font-semibold text-amber">
              <AlertTriangle className="size-3.5" aria-hidden="true" />
              {FRESHNESS_LABEL[fresh]}
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 pl-8">
        {directions && (
          <a
            href={directions}
            target="_blank"
            rel="noopener noreferrer"
            className={`${smallButton} bg-brand-black text-white hover:bg-charcoal`}
          >
            <Navigation className="size-3.5" aria-hidden="true" />
            {WHERE_COPY.directions}
          </a>
        )}
        {report === 'done' ? (
          <p role="status" className="font-body text-xs text-charcoal-soft">
            {WHERE_COPY.notThereThanks}
          </p>
        ) : (
          <button
            type="button"
            onClick={() => onReport(stockist.stockistId)}
            disabled={report === 'sending'}
            className={`${smallButton} text-charcoal underline-offset-2 hover:underline disabled:opacity-60`}
          >
            {report === 'sending' ? WHERE_COPY.notThereSending : WHERE_COPY.notThere}
          </button>
        )}
        {report === 'failed' && (
          <p role="alert" className="font-body text-xs text-red-700">
            {WHERE_COPY.notThereFailed}
          </p>
        )}
      </div>
    </li>
  )
}

function MissingRow({
  pick,
  brand,
  note,
  said,
  onAsk,
}: {
  pick: PickedPlace
  brand: string
  note: string
  said: 'copied' | 'failed' | undefined
  onAsk: (id: string, note: string) => void
}) {
  return (
    <li data-testid="missing-row" className="flex flex-col gap-2 rounded-xl border border-dashed border-charcoal/30 p-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 inline-flex size-5 shrink-0 rounded-full border-2 border-dashed border-charcoal/40" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-subhead text-sm font-semibold text-brand-black">{storeLine({ name: pick.name, street: pick.address })}</p>
          <p className="font-body text-xs text-charcoal-soft">{WHERE_COPY.missing(brand)}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 pl-8">
        <button
          type="button"
          onClick={() => onAsk(pick.id, note)}
          className={`${smallButton} bg-white text-brand-black ring-1 ring-charcoal/20 hover:ring-charcoal/40`}
        >
          {WHERE_COPY.askToCarry(pick.name)}
        </button>
        {said && (
          <p role="status" className="font-body text-xs text-charcoal-soft">
            {said === 'copied' ? WHERE_COPY.copied : WHERE_COPY.copyFailed}
          </p>
        )}
      </div>
    </li>
  )
}

function PickupRow({ row }: { row: NearbyRow }) {
  const directions = directionsUrl(row.place)
  return (
    <li data-testid="pickup-row" className="flex flex-col gap-2 rounded-xl bg-white p-4 ring-1 ring-charcoal/10">
      <div className="flex items-start gap-3">
        <MapPin className="mt-0.5 size-5 shrink-0 text-brand-black" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-subhead text-sm font-semibold text-brand-black">{storeLine(row.place)}</p>
          <p className="font-body text-xs text-charcoal-soft">
            {row.distance ? `${distanceText(row.distance)} · ${WHERE_COPY.pickupRow}` : WHERE_COPY.pickupRow}
          </p>
        </div>
      </div>
      {directions && (
        <div className="pl-8">
          <a
            href={directions}
            target="_blank"
            rel="noopener noreferrer"
            className={`${smallButton} bg-brand-black text-white hover:bg-charcoal`}
          >
            <Navigation className="size-3.5" aria-hidden="true" />
            {WHERE_COPY.directions}
          </a>
        </div>
      )}
    </li>
  )
}

// ─── The section ─────────────────────────────────────────────────────────────

export function ProductWhereToBuy(props: ProductWhereToBuyProps) {
  const { kind, productId, productSlug, productName, brandName, stockists, online, seller, pickup, photo = null } = props
  const myStores = useMyStores()
  const baseId = useId()
  const tabRefs = useRef<Partial<Record<WhereTab, HTMLButtonElement | null>>>({})
  const [chosen, setChosen] = useState<WhereTab | null>(null)
  const [origin, setOrigin] = useState<Origin>({ kind: 'none' })
  const [near, setNear] = useState<NearState>('idle')
  const [reports, setReports] = useState<Record<string, SendState>>({})
  const [asked, setAsked] = useState<Record<string, 'copied' | 'failed'>>({})

  const ready = myStores.status === 'ready'
  const picks = toPicked(myStores.stores)
  const { yours, nearby } = buildStoreRows({ stockists, picks, origin, pickup })
  const measurable = canMeasure(origin, picks)
  const sellerOnline = !!seller && (seller.digital || seller.ships)
  const onlineCount = kind === 'seller' ? (sellerOnline ? 1 : 0) : online.length
  const yoursCount = yours.filter((r) => r.kind === 'listed').length

  const tab: WhereTab =
    chosen ??
    (kind === 'seller'
      ? defaultTab('seller', false, sellerOnline)
      : ready
        ? defaultTab('directory', picks.length > 0)
        : 'yours')
  const counts: Record<WhereTab, number> = { yours: yoursCount, nearby: nearby.length, online: onlineCount }

  const select = (t: WhereTab, focus = false) => {
    setChosen(t)
    if (focus) tabRefs.current[t]?.focus()
  }

  const locate = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setNear('unsupported')
      return
    }
    setNear('locating')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setNear('idle')
        setOrigin({ kind: 'you', point: { lat: roundCoord(pos.coords.latitude), lng: roundCoord(pos.coords.longitude) } })
      },
      (err) => setNear(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable'),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 }
    )
  }

  const report = async (stockistId: string) => {
    setReports((r) => ({ ...r, [stockistId]: 'sending' }))
    try {
      const res = await fetch(`/api/marketplace/stockists/${encodeURIComponent(stockistId)}/report`, { method: 'POST' })
      // 429 means this device already told us about this row: thank them the same.
      setReports((r) => ({ ...r, [stockistId]: res.ok || res.status === 429 ? 'done' : 'failed' }))
    } catch {
      setReports((r) => ({ ...r, [stockistId]: 'failed' }))
    }
  }

  const ask = async (pickId: string, note: string) => {
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ text: note })
        return
      }
      await navigator.clipboard.writeText(note)
      setAsked((a) => ({ ...a, [pickId]: 'copied' }))
    } catch (err) {
      // The shopper closed the share sheet: nothing to say.
      if (err instanceof DOMException && err.name === 'AbortError') return
      setAsked((a) => ({ ...a, [pickId]: 'failed' }))
    }
  }

  // Map (406): the shopper's stores that stock it, then the nearby ones, or
  // every store when there is nothing to measure from. ProductMap fills the
  // shopper's own and orders them.
  const item = { id: productId, name: productName, photo, priceText: seller?.priceText ?? null }
  const mapStores: MapStore[] = []
  for (const r of yours) if (r.kind === 'listed') mapStores.push(mapStoreOf(r.stockist.store, item, r.stockist, r.distance))
  if (measurable) for (const r of nearby) mapStores.push(mapStoreOf(r.place, item, r.stockist, r.distance))
  else {
    if (pickup) mapStores.push(mapStoreOf(pickup, item, null, null))
    for (const s of stockists) mapStores.push(mapStoreOf(s.store, item, s, null))
  }

  const noStockists = stockists.length === 0 && !pickup
  const pickButton = (
    <button
      type="button"
      onClick={(e) => openMyStoresSheet(e.currentTarget)}
      className={`${smallButton} bg-brand-black text-white hover:bg-charcoal`}
    >
      {WHERE_COPY.pickYours}
    </button>
  )

  const panel = () => {
    if (tab === 'yours') {
      if (!ready) return <p className="font-body text-sm text-charcoal-soft">{WHERE_COPY.loadingStores}</p>
      if (picks.length === 0) {
        return (
          <div className="space-y-3" data-testid="where-pick">
            <p className="font-body text-sm text-charcoal">{WHERE_COPY.pickYoursBody}</p>
            {pickButton}
          </div>
        )
      }
      return (
        <ul className="space-y-3">
          {yours.map((r) =>
            r.kind === 'listed' ? (
              <StockistRow
                key={r.stockist.stockistId}
                stockist={r.stockist}
                distance={r.distance}
                report={reports[r.stockist.stockistId]}
                onReport={report}
              />
            ) : (
              <MissingRow
                key={r.pick.id}
                pick={r.pick}
                brand={brandName}
                note={askToCarryNote({ store: r.pick.name, product: productName, brand: brandName, url: props.pageUrl })}
                said={asked[r.pick.id]}
                onAsk={ask}
              />
            )
          )}
        </ul>
      )
    }

    if (tab === 'nearby') {
      const pickupRow = nearby.find((r) => r.kind === 'pickup')
      const stores = nearby.filter((r) => r.kind === 'stockist')
      return (
        <div className="space-y-3">
          {pickupRow && (
            <ul>
              <PickupRow row={pickupRow} />
            </ul>
          )}
          {!measurable ? (
            <div className="space-y-3" data-testid="where-measure">
              <p className="font-body text-sm text-charcoal">{WHERE_COPY.measureBody}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={locate}
                  disabled={near === 'locating'}
                  className={`${smallButton} bg-brand-black text-white hover:bg-charcoal disabled:opacity-60`}
                >
                  <LocateFixed className="size-3.5" aria-hidden="true" />
                  {near === 'locating' ? NEAR_COPY.locating : WHERE_COPY.useLocation}
                </button>
                {ready && picks.length === 0 && pickButton}
              </div>
              {near !== 'idle' && near !== 'locating' && (
                <p role="alert" className="font-body text-xs text-red-700">
                  {NEAR_COPY[near]}
                </p>
              )}
            </div>
          ) : stores.length === 0 ? (
            <p className="font-body text-sm text-charcoal-soft">{WHERE_COPY.noneNearby}</p>
          ) : (
            <ul className="space-y-3">
              {stores.map((r) => (
                <StockistRow
                  key={r.stockist!.stockistId}
                  stockist={r.stockist!}
                  distance={r.distance}
                  report={reports[r.stockist!.stockistId]}
                  onReport={report}
                />
              ))}
            </ul>
          )}
        </div>
      )
    }

    // Online
    if (kind === 'seller' && seller) {
      if (!sellerOnline) return <p className="font-body text-sm text-charcoal-soft">{WHERE_COPY.pickupOnlineNote}</p>
      return (
        <ul>
          <li data-testid="online-row" className="flex flex-wrap items-center gap-3 rounded-xl bg-white p-4 ring-1 ring-charcoal/10">
            {seller.digital ? (
              <Download className="size-5 shrink-0 text-brand-black" aria-hidden="true" />
            ) : (
              <Truck className="size-5 shrink-0 text-brand-black" aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-subhead text-sm font-semibold text-brand-black">
                {seller.shopName} · {seller.digital ? WHERE_COPY.instantDownload : WHERE_COPY.shipsToYou}
              </p>
              <p className="font-body text-xs text-charcoal-soft">
                {seller.digital ? BUY_COPY.soldBy(seller.shopName) : BUY_COPY.soldShipped(seller.shopName)}
                {seller.priceText ? <span className="tabular-nums"> · {seller.priceText}</span> : null}
              </p>
            </div>
            <a href="#buy-box" className={`${smallButton} bg-brand-black text-gold hover:bg-brand-black/90`}>
              {WHERE_COPY.buyHere}
            </a>
          </li>
        </ul>
      )
    }
    if (online.length === 0) return <p className="font-body text-sm text-charcoal-soft">{WHERE_COPY.noOnline}</p>
    return (
      <ul className="space-y-3">
        {online.map((o) => (
          <li key={o.stockistId} data-testid="online-row" className="flex items-center gap-3 rounded-xl bg-white p-4 ring-1 ring-charcoal/10">
            <ExternalLink className="size-5 shrink-0 text-brand-black" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-subhead text-sm font-semibold text-brand-black">{o.name}</p>
              <p className="font-body text-xs text-charcoal-soft">{WHERE_COPY.priceOnSite}</p>
            </div>
            <a
              href={o.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => countClick({ productId, ctaType: 'online-store', url: o.url, storeId: o.storeId })}
              aria-label={`${WHERE_COPY.open} ${o.name}`}
              className={`${smallButton} bg-brand-black text-white hover:bg-charcoal`}
            >
              {WHERE_COPY.open}
            </a>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <section id="where-to-buy" aria-labelledby={`${baseId}-h`} data-testid="where-to-buy" className="scroll-mt-24">
      <h2 id={`${baseId}-h`} className="font-headline text-2xl text-brand-black">
        {WHERE_COPY.heading}
      </h2>
      <p className="mt-1 font-body text-sm text-charcoal-soft">{WHERE_COPY.intro}</p>

      {kind === 'directory' && noStockists && online.length === 0 ? (
        <div className="mt-5 space-y-3 rounded-2xl bg-white p-5 ring-1 ring-charcoal/10" data-testid="where-empty">
          <p className="font-body text-sm text-charcoal">{WHERE_COPY.noStores}</p>
          <SuggestStoreButton productSlug={productSlug} productName={productName} />
        </div>
      ) : (
        <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0">
            <div
              role="tablist"
              aria-label={WHERE_COPY.tabsLabel}
              className="flex gap-1 overflow-x-auto rounded-full bg-[#f5f5f7] p-1"
              onKeyDown={(e) => {
                const t = nextTab(tab, e.key)
                if (t) {
                  e.preventDefault()
                  select(t, true)
                }
              }}
            >
              {WHERE_TABS.map((t) => (
                <button
                  key={t}
                  ref={(el) => {
                    tabRefs.current[t] = el
                  }}
                  type="button"
                  role="tab"
                  id={`${baseId}-tab-${t}`}
                  aria-selected={tab === t}
                  aria-controls={`${baseId}-panel`}
                  tabIndex={tab === t ? 0 : -1}
                  onClick={() => select(t)}
                  data-tab={t}
                  className={`min-h-[44px] flex-1 whitespace-nowrap rounded-full px-3 font-subhead text-xs font-semibold sm:text-sm ${
                    tab === t ? 'bg-white text-brand-black shadow-sm' : 'text-charcoal-soft hover:text-brand-black'
                  } ${focusRing}`}
                >
                  <span className="sm:hidden">{tabLabel(t, counts[t], true)}</span>
                  <span className="hidden sm:inline">{tabLabel(t, counts[t])}</span>
                </button>
              ))}
            </div>
            <div
              role="tabpanel"
              id={`${baseId}-panel`}
              aria-labelledby={`${baseId}-tab-${tab}`}
              tabIndex={0}
              data-panel={tab}
              className={`mt-4 rounded-2xl ${focusRing}`}
            >
              {panel()}
            </div>
            {kind === 'directory' && stockists.length === 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <p className="font-body text-sm text-charcoal-soft">{WHERE_COPY.noStores}</p>
                <SuggestStoreButton productSlug={productSlug} productName={productName} />
              </div>
            )}
          </div>
          <ProductMap
            stores={mapStores}
            stockNote={false}
            className="lg:sticky lg:top-24 lg:self-start"
            mapClassName="h-[260px] lg:h-[420px]"
            sheetPlacement="below"
          />
        </div>
      )}

      <p className="mt-6 font-body text-xs text-charcoal-soft" data-testid="where-later">
        {WHERE_COPY.later}
      </p>
    </section>
  )
}
