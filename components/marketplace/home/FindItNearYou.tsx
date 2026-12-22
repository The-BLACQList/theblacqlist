'use client'

// Ticket 405 (round 8b "B, Mapped", founder 2026-12-18): Find It Near You on
// the Shop home. Chips for products stocked near the shopper's stores (214),
// the selected product's strip, its store rows in the 406 order, a Ships to
// You row when it sells in our cart, and the 406 map with its stores. The rows
// are read on the server for everyone (lib/marketplace/nearYou.ts) and
// narrowed here (nearYouShared.ts), so changing a chip never loads a page. It
// never asks for the shopper's location. With nothing to show it says so,
// with Pick Your Stores and Suggest a Store: the section never hides.

import Image from 'next/image'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { AlertTriangle, Navigation, Store, Truck } from 'lucide-react'

import { ProductMap } from '@/components/marketplace/map/ProductMap'
import { SuggestStoreButton } from '@/components/marketplace/product/SuggestStoreButton'
import { directionsUrl } from '@/lib/listings/directions'
import { resolveRemoteImage } from '@/lib/listings/coverImage'
import { addVariant } from '@/lib/marketplace/cart/addVariant'
import { freshnessLine, storeMeta } from '@/lib/marketplace/map/storeMap'
import { useMyStores } from '@/lib/marketplace/myStores/client'
import { nearChips, nearRows, reportThanks, type NearProduct, type NearRow, type NearYouData } from '@/lib/marketplace/nearYouShared'
import type { PickedPlace } from '@/lib/marketplace/productPageShared'
import { cn } from '@/lib/utils'

import { FIND_NEAR, NO_PHOTO } from './copy'
import { PickStoresButton } from './PickStoresButton'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'
const smallButton = `inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 font-subhead text-xs font-semibold ${focusRing}`

type SendState = 'sending' | 'done' | 'failed'
type AddState = 'adding' | 'added' | 'failed'

export function FindItNearYou({ data }: { data: NearYouData }) {
  const mine = useMyStores()
  const picks: PickedPlace[] = useMemo(
    () => mine.stores.map((s) => ({ id: s.id, name: s.name, address: s.address, city: s.city, state: s.state, lat: s.lat, lng: s.lng })),
    [mine.stores]
  )
  // Rows this shopper just reported: stockist id → when.
  const [reported, setReported] = useState<Record<string, string>>({})
  const [sends, setSends] = useState<Record<string, SendState>>({})
  const [chosen, setChosen] = useState<string | null>(null)

  const { mode, products } = useMemo(() => nearChips(data, picks), [data, picks])
  const product = products.find((p) => p.id === chosen) ?? products[0] ?? null
  const rows = useMemo(() => (product ? nearRows(product, data, picks, reported) : []), [product, data, picks, reported])

  const report = async (stockistId: string) => {
    setSends((r) => ({ ...r, [stockistId]: 'sending' }))
    try {
      const res = await fetch(`/api/marketplace/stockists/${encodeURIComponent(stockistId)}/report`, { method: 'POST' })
      // 429 means this device already told us about this row: thank them the same.
      if (res.ok || res.status === 429) {
        setSends((r) => ({ ...r, [stockistId]: 'done' }))
        setReported((r) => ({ ...r, [stockistId]: new Date().toISOString() }))
      } else setSends((r) => ({ ...r, [stockistId]: 'failed' }))
    } catch {
      setSends((r) => ({ ...r, [stockistId]: 'failed' }))
    }
  }

  const add = product?.ships?.variantId
    ? async () => {
        const r = await addVariant(product.ships!.variantId!, mine.signedIn, FIND_NEAR.addFailed)
        if (!r.ok) throw new Error(r.message)
      }
    : undefined

  // Until the shopper's stores load, the 'anywhere' rows would flash and swap.
  const loading = mine.status !== 'ready'

  return (
    <section
      aria-labelledby="find-near-heading"
      data-testid="find-it-near-you"
      className="overflow-hidden rounded-2xl bg-white px-4 py-6 ring-1 ring-charcoal/10 sm:px-8 md:py-8"
    >
      <p className="font-subhead text-xs font-bold uppercase tracking-[0.12em] text-amber">{FIND_NEAR.eyebrow}</p>
      <h2 id="find-near-heading" className="mt-1.5 font-headline text-2xl leading-tight text-brand-black md:text-3xl">
        {FIND_NEAR.title}
      </h2>

      {loading ? (
        <div className="mt-5 h-[220px] animate-pulse rounded-xl bg-[#f5f5f7] motion-reduce:animate-none" aria-hidden="true" />
      ) : !product ? (
        <Empty />
      ) : (
        <>
          <Chips mode={mode} products={products} selectedId={product.id} onSelect={setChosen} />
          {mode === 'anywhere' && (
            <p className="mt-2 font-body text-sm text-charcoal">
              {FIND_NEAR.anywhereNote}{' '}
              <PickStoresButton
                label={FIND_NEAR.stores}
                className={`inline-flex min-h-[44px] items-center gap-1.5 font-subhead text-sm font-semibold text-amber underline-offset-2 hover:underline ${focusRing}`}
              />
            </p>
          )}

          <div className="mt-5 grid gap-6 lg:grid-cols-12 lg:gap-8">
            <div className="min-w-0 lg:col-span-6" aria-live="polite">
              <Strip product={product} />
              <ul className="mt-3 flex flex-col gap-2" data-testid="find-near-rows">
                {rows.map((r) => (
                  <StoreRow key={r.store.id} row={r} brand={product.brand} send={sends[r.stockist.stockistId]} onReport={report} />
                ))}
              </ul>
              {product.ships && <ShipsRow product={product} signedIn={mine.signedIn} />}
            </div>
            <ProductMap
              stores={rows.map((r) => r.store)}
              onAdd={add}
              className="lg:col-span-6"
              mapClassName="h-[300px] lg:h-[420px]"
              sheetPlacement="over"
            />
          </div>
        </>
      )}
    </section>
  )
}

function Chips({
  mode,
  products,
  selectedId,
  onSelect,
}: {
  mode: 'yours' | 'anywhere'
  products: NearProduct[]
  selectedId: string
  onSelect: (id: string) => void
}) {
  const label = mode === 'yours' ? FIND_NEAR.chipsYours : FIND_NEAR.chipsAnywhere
  return (
    <div className="mt-4" role="group" aria-label={label.replace(/:$/, '')}>
      <p className="font-subhead text-sm font-semibold text-brand-black" aria-hidden="true">
        {label}
      </p>
      <div className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
        {products.map((p) => {
          const on = p.id === selectedId
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={on}
              data-testid="find-near-chip"
              onClick={() => onSelect(p.id)}
              className={cn(
                'inline-flex min-h-[44px] max-w-[16rem] shrink-0 items-center rounded-full border-[1.5px] px-4 font-body text-sm font-semibold',
                on ? 'border-brand-black bg-brand-black text-white' : 'border-charcoal/25 bg-white text-brand-black hover:border-brand-black',
                focusRing
              )}
            >
              <span className="truncate">{p.name}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Strip({ product }: { product: NearProduct }) {
  const image = resolveRemoteImage(product.photo)
  return (
    <div data-testid="find-near-strip" className="relative flex items-center gap-3 rounded-xl bg-[#f5f5f7] p-2.5">
      <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-[var(--shop-inset)] lg:size-20">
        {image ? (
          <Image src={image.src} unoptimized={image.unoptimized} alt="" fill sizes="80px" className="object-cover" />
        ) : (
          <span className="flex h-full w-full items-center justify-center px-1 text-center font-body text-[10px] font-semibold leading-tight text-charcoal" aria-hidden="true">
            {NO_PHOTO}
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-body text-xs text-charcoal-soft">{FIND_NEAR.showing}</p>
        <p className="font-body text-sm font-semibold leading-snug text-brand-black">
          <Link href={product.href} className={`line-clamp-2 hover:text-amber ${focusRing}`}>
            {product.name}
          </Link>
        </p>
        <p className="truncate font-body text-xs text-charcoal">{product.brand}</p>
      </div>
      {product.priceText && (
        <p className="shrink-0 self-start font-body text-[15px] font-bold tabular-nums text-brand-black">{product.priceText}</p>
      )}
    </div>
  )
}

function StoreRow({
  row,
  brand,
  send,
  onReport,
}: {
  row: NearRow
  brand: string
  send: SendState | undefined
  onReport: (stockistId: string) => void
}) {
  const { store, stockist } = row
  const fresh = freshnessLine({ brandUpdatedAt: stockist.brandUpdatedAt, reportedAt: stockist.reportedAt })
  const warn = fresh.kind !== 'current'
  const directions = directionsUrl({ name: store.name, street: store.street, city: store.city, state: store.state, zip: store.zip, lat: store.lat, lng: store.lng })
  const reportedHere = stockist.reportedAt !== null
  return (
    <li
      data-testid="find-near-row"
      data-freshness={fresh.kind}
      className={cn('flex flex-col gap-2 rounded-xl bg-white p-4 ring-1', warn ? 'ring-amber/60' : 'ring-charcoal/10')}
    >
      <div className="flex items-start gap-3">
        <Store className="mt-0.5 size-5 shrink-0 text-brand-black" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 font-subhead text-sm font-semibold text-brand-black">
            {store.name}
            {store.picked && (
              <span className="rounded-full bg-brand-black px-2 py-0.5 font-body text-[length:var(--shop-badge)] font-semibold text-white">{FIND_NEAR.yourStore}</span>
            )}
          </p>
          <p className="font-body text-xs text-charcoal-soft">{storeMeta(store)}</p>
          <p className={cn('mt-1 inline-flex items-center gap-1 font-body text-xs', warn ? 'font-semibold text-amber' : 'text-charcoal-soft')}>
            {warn && <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />}
            {fresh.text}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 pl-8">
        {directions && (
          <a href={directions} target="_blank" rel="noopener noreferrer" className={`${smallButton} bg-brand-black text-white hover:bg-charcoal`}>
            <Navigation className="size-3.5" aria-hidden="true" />
            {FIND_NEAR.directions}
          </a>
        )}
        {send === 'done' ? (
          <p role="status" className="font-body text-xs text-charcoal-soft">
            {reportThanks(brand)}
          </p>
        ) : (
          !reportedHere && (
            <button
              type="button"
              onClick={() => onReport(stockist.stockistId)}
              disabled={send === 'sending'}
              aria-label={`${FIND_NEAR.notThere}: ${store.name}`}
              className={`${smallButton} text-charcoal underline-offset-2 hover:underline disabled:opacity-60`}
            >
              {send === 'sending' ? FIND_NEAR.sending : FIND_NEAR.notThere}
            </button>
          )
        )}
        {send === 'failed' && (
          <p role="alert" className="font-body text-xs text-red-700">
            {FIND_NEAR.failed}
          </p>
        )}
      </div>
    </li>
  )
}

function ShipsRow({ product, signedIn }: { product: NearProduct; signedIn: boolean }) {
  const ships = product.ships!
  const [state, setState] = useState<{ id: string; s: AddState } | null>(null)
  // A chip change resets the button.
  const add = state?.id === product.id ? state.s : undefined
  const onAdd = async () => {
    if (!ships.variantId) return
    setState({ id: product.id, s: 'adding' })
    const r = await addVariant(ships.variantId, signedIn, FIND_NEAR.addFailed)
    setState({ id: product.id, s: r.ok ? 'added' : 'failed' })
  }
  return (
    <div data-testid="find-near-ships" className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-white p-4 ring-1 ring-charcoal/10">
      <Truck className="size-5 shrink-0 text-brand-black" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-subhead text-sm font-semibold text-brand-black">
          {FIND_NEAR.shipsTitle} · <span className="tabular-nums">{ships.priceText}</span>
        </p>
        {ships.shipsBy && <p className="font-body text-xs text-charcoal-soft">{ships.shipsBy}</p>}
      </div>
      {ships.variantId ? (
        <button
          type="button"
          onClick={onAdd}
          disabled={add === 'adding'}
          aria-label={`${FIND_NEAR.addToCart}: ${product.name}`}
          className={`${smallButton} bg-brand-black text-white hover:bg-charcoal disabled:opacity-60`}
        >
          {add === 'adding' ? FIND_NEAR.adding : add === 'added' ? FIND_NEAR.added : FIND_NEAR.addToCart}
        </button>
      ) : (
        <Link href={product.href} className={`${smallButton} bg-brand-black text-white hover:bg-charcoal`}>
          {FIND_NEAR.chooseOptions}
        </Link>
      )}
      {add === 'failed' && (
        <p role="alert" className="w-full font-body text-xs text-red-700">
          {FIND_NEAR.addFailed}
        </p>
      )}
    </div>
  )
}

function Empty() {
  return (
    <div data-testid="find-near-empty" className="mt-4">
      <p className="font-subhead text-lg font-semibold text-brand-black">{FIND_NEAR.emptyTitle}</p>
      <p className="mt-1 max-w-[52ch] font-body text-[15px] text-charcoal">{FIND_NEAR.emptyBody}</p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <PickStoresButton
          label={FIND_NEAR.stores}
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-brand-black px-6 font-subhead text-sm font-bold text-white hover:bg-charcoal ${focusRing}`}
        />
        <SuggestStoreButton />
      </div>
    </div>
  )
}
