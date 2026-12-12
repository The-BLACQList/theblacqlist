'use client'

// Ticket 218: Shop My List. The working list (215) checked by Cue, one row at
// a time, then grouped by where the shopper buys each item: In Your Stores,
// Ships to You, Near You, Still Open (S2 B).
//
//   * Before the first check the My Stores sheet opens once, for a shopper
//     with no stores who hasn't tapped Not Now (214's askForMyStores).
//   * Cue never adds to the cart. Add to Cart and Add These to Cart are the
//     shopper's taps, through the same /api/cart/items as the product page.
//   * The list stays on this device whatever happens: a limit, the kill
//     switch or an error only change what this page says.
//   * Save This List (219) sits under the summary once the check is done.
//     Shopping a saved list again picks its saved items where the check
//     offers them, and the button becomes Update Saved List.

import Image from 'next/image'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { MapPin, Store, Truck } from 'lucide-react'

import { GoldBrandMark } from '@/components/ui/gold-brand-mark'
import { SuggestBrandButton } from '@/components/marketplace/department/SuggestBrandForm'
import { NO_STORES } from '@/components/marketplace/department/copy'
import {
  bestTag,
  chosenVariant,
  decodeListEvent,
  groupRows,
  shipsHeader,
  shipsSubtotal,
  summaryLine,
  type ListFallback,
  type ListProduct,
  type ListRow,
  type PlacedItem,
} from '@/lib/ai/cue/shopList'
import { directionsUrl } from '@/lib/listings/directions'
import { isOpenNow } from '@/lib/listings/openStatus'
import { CART_PATH } from '@/lib/marketplace/cart/constants'
import { announceCartCount, readLocalCart, setLocalLine } from '@/lib/marketplace/cart/localCart'
import { askForMyStores, openMyStoresSheet, useMyStores } from '@/lib/marketplace/myStores/client'
import { itemsFromRows, savedPick, savedVariantPicks } from '@/lib/marketplace/savedLists/fromRows'
import { activeFor, readActiveList } from '@/lib/marketplace/savedLists/shared'
import { distanceLabel, type MyStore } from '@/lib/marketplace/myStores/shared'
import { rangeText, shortDate } from '@/lib/marketplace/productPageShared'
import { productHref, sellerPrice } from '@/lib/marketplace/shopItem'
import { removeFromWorkingList } from '@/lib/marketplace/workingList'
import { useWorkingList } from '@/lib/marketplace/useWorkingList'
import { cn } from '@/lib/utils'

import { GROUP_COPY, ITEM_COPY, LIST_COPY, LIST_STATES, OPEN_COPY } from './copy'
import { SaveListPanel } from './SaveListPanel'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'
const linkCls = cn('rounded-sm font-body text-sm font-semibold text-amber hover:text-brand-black', focusRing)
const smallBtn = cn(
  'inline-flex min-h-[44px] items-center justify-center rounded-full border border-charcoal/15 bg-white px-4 font-body text-sm font-semibold text-brand-black hover:border-amber',
  focusRing
)
const primaryBtn = cn(
  'inline-flex min-h-[44px] items-center justify-center rounded-full bg-amber px-5 font-body text-sm font-semibold text-white hover:bg-brand-black disabled:opacity-60',
  focusRing
)

type Phase = 'waiting' | 'checking' | 'done' | 'fallback'

/** One check of the list: POST /api/cue/list, read line by line. */
async function runCheck(
  lines: readonly string[],
  stores: readonly string[],
  signal: AbortSignal,
  on: { start(total: number): void; row(row: ListRow): void }
): Promise<'done' | ListFallback> {
  let res: Response
  try {
    res = await fetch('/api/cue/list', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lines, stores }),
      signal,
    })
  } catch {
    return 'error'
  }
  if (!res.ok || !res.body) return 'error'
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let outcome: 'done' | ListFallback = 'error'
  const handle = (line: string) => {
    const event = decodeListEvent(line)
    if (!event) return
    if (event.type === 'start') on.start(event.total)
    else if (event.type === 'row') on.row(event.row)
    else if (event.type === 'done') outcome = 'done'
    else if (event.type === 'fallback') outcome = event.reason
  }
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let nl = buffer.indexOf('\n')
      while (nl >= 0) {
        handle(buffer.slice(0, nl))
        buffer = buffer.slice(nl + 1)
        nl = buffer.indexOf('\n')
      }
    }
    handle(buffer)
  } catch {
    return 'error'
  }
  return outcome
}

/** Add one variant, the way the product page's Buy Box does. */
async function addVariant(
  variantId: string,
  signedIn: boolean
): Promise<{ ok: true; lowered: boolean; quantity: number } | { ok: false; message: string }> {
  const local = signedIn ? [] : readLocalCart()
  const current = local.find((l) => l.variantId === variantId)?.quantity ?? 0
  try {
    const res = await fetch('/api/cart/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        signedIn ? { variantId, quantity: 1 } : { variantId, quantity: 1, current, lineCount: local.length }
      ),
    })
    const json = (await res.json().catch(() => null)) as {
      data?: { quantity: number; lowered: boolean; count: number | null }
      error?: string
    } | null
    if (!res.ok || !json?.data) return { ok: false, message: json?.error ?? ITEM_COPY.failed }
    if (signedIn) announceCartCount(json.data.count ?? 0)
    else setLocalLine(variantId, json.data.quantity)
    return { ok: true, lowered: json.data.lowered, quantity: json.data.quantity }
  } catch {
    return { ok: false, message: ITEM_COPY.failed }
  }
}

const noSubscribe = () => () => {}

/** False on the server and the first paint, true once in the browser. */
function useInBrowser(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false
  )
}

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i])
}

export function ShopMyList() {
  const lines = useWorkingList()
  const myStores = useMyStores()
  const mounted = useInBrowser()
  const [asked, setAsked] = useState(false)
  const [phase, setPhase] = useState<Phase>('waiting')
  const [reason, setReason] = useState<ListFallback | null>(null)
  const [checked, setChecked] = useState<readonly string[]>([])
  const [checkedStores, setCheckedStores] = useState<readonly string[]>([])
  const [total, setTotal] = useState(0)
  const [rows, setRows] = useState<ListRow[]>([])
  const [picks, setPicks] = useState<Record<number, number>>({})
  const [skipped, setSkipped] = useState<ReadonlySet<number>>(new Set())
  const [removed, setRemoved] = useState<ReadonlySet<number>>(new Set())
  const [variantPicks, setVariantPicks] = useState<Record<string, string>>({})
  const abort = useRef<AbortController | null>(null)

  useEffect(() => () => abort.current?.abort(), [])

  const storeIds = useMemo(() => myStores.stores.map((s) => s.id), [myStores.stores])

  const start = useCallback(
    (list: readonly string[], stores: readonly string[]) => {
      abort.current?.abort()
      const ctrl = new AbortController()
      abort.current = ctrl
      setPhase('checking')
      setReason(null)
      setChecked(list)
      setCheckedStores(stores)
      setTotal(list.length)
      setRows([])
      setPicks({})
      setSkipped(new Set())
      setRemoved(new Set())
      // A saved list shopped again (219): its picks, where the check offers them.
      const saved = activeFor(readActiveList(), list)
      setVariantPicks((v) => ({ ...v, ...savedVariantPicks(saved) }))
      void runCheck(list, stores, ctrl.signal, {
        start: (n) => setTotal(n),
        row: (row) => {
          setRows((r) => [...r, row])
          const pickIndex = savedPick(row, saved)
          if (pickIndex !== undefined) setPicks((p) => ({ ...p, [row.index]: pickIndex }))
        },
      }).then((outcome) => {
        if (ctrl.signal.aborted) return
        if (outcome === 'done') setPhase('done')
        else {
          setReason(outcome)
          setPhase('fallback')
        }
      })
    },
    []
  )

  // Before the first results: the My Stores sheet, once (214).
  useEffect(() => {
    if (!mounted || asked || lines.length === 0) return
    let live = true
    void askForMyStores().finally(() => {
      if (live) setAsked(true)
    })
    return () => {
      live = false
    }
  }, [mounted, asked, lines.length])

  // Then the check, as soon as the sheet is closed.
  useEffect(() => {
    if (!asked || phase !== 'waiting' || lines.length === 0) return
    if (myStores.status !== 'ready' || myStores.sheetOpen) return
    // Next tick: a sheet that is about to open gets its turn first.
    const t = setTimeout(() => start(lines, storeIds), 0)
    return () => clearTimeout(t)
  }, [asked, phase, lines, myStores.status, myStores.sheetOpen, storeIds, start])

  const storeById = useMemo(() => new Map(myStores.stores.map((s) => [s.id, s])), [myStores.stores])
  const grouped = useMemo(
    () =>
      groupRows(
        rows,
        picks,
        removed,
        storeIds
      ),
    [rows, picks, removed, storeIds]
  )
  const checking = phase === 'checking'
  const saveItems = useMemo(
    () => (phase === 'done' ? itemsFromRows(rows, picks, removed, variantPicks) : []),
    [phase, rows, picks, removed, variantPicks]
  )
  const activeList = useMemo(() => (mounted && phase === 'done' ? activeFor(readActiveList(), checked) : null), [mounted, phase, checked])

  if (!mounted) return <div className="min-h-[60vh]" aria-hidden="true" />

  if (lines.length === 0 && phase === 'waiting') {
    return (
      <EmptyState />
    )
  }

  const swap = (row: ListRow) => {
    const options = row.status === 'matched' || row.status === 'choices' ? row.options.length : 0
    if (options < 2) return
    setPicks((p) => ({ ...p, [row.index]: ((p[row.index] ?? 0) + 1) % options }))
  }
  const pick = (row: ListRow, i: number) => setPicks((p) => ({ ...p, [row.index]: i }))
  const skip = (row: ListRow) => setSkipped((s) => new Set(s).add(row.index))
  const remove = (row: ListRow) => {
    removeFromWorkingList(row.line)
    setRemoved((s) => new Set(s).add(row.index))
  }

  const storesChanged = phase === 'done' && !sameIds(storeIds, checkedStores)
  const storeNames = myStores.stores.map((s) => s.name).join(', ')
  const done = rows.length

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-black">
            <GoldBrandMark className="size-5" title="Cue" />
          </span>
          <h1 className="font-headline text-2xl text-brand-black md:text-3xl">{LIST_COPY.title}</h1>
        </div>
        {phase === 'done' && (
          <p className="font-body text-base text-brand-black" data-testid="list-summary">
            {summaryLine(grouped)}
          </p>
        )}
        {phase === 'done' && myStores.status === 'ready' && (
          <SaveListPanel items={saveItems} signedIn={myStores.signedIn} active={activeList} />
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-body text-sm text-charcoal-soft">
          {storeNames && <span>{LIST_COPY.myStores(storeNames)}</span>}
          <Link href="/marketplace#shop-list" className={linkCls}>
            {LIST_COPY.editList}
          </Link>
        </div>
        <p role="status" aria-live="polite" className="font-body text-sm text-charcoal-soft" data-testid="list-progress">
          {checking ? `${LIST_COPY.checking} ${LIST_COPY.progress(done, total)}` : ''}
        </p>
        {storesChanged && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="font-body text-sm text-charcoal-soft">{LIST_COPY.storesChanged}</p>
            <button type="button" className={smallBtn} onClick={() => start(lines, storeIds)}>
              {LIST_COPY.checkAgain}
            </button>
          </div>
        )}
      </header>

      {myStores.status === 'ready' && myStores.stores.length === 0 && phase !== 'fallback' && (
        <section
          aria-labelledby="list-no-stores"
          className="flex flex-col items-start gap-2 rounded-2xl bg-white p-4 ring-1 ring-charcoal/10 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <h2 id="list-no-stores" className="font-subhead text-base font-semibold text-brand-black">
              {NO_STORES.title}
            </h2>
            <p className="font-body text-sm text-charcoal-soft">{NO_STORES.body}</p>
          </div>
          <button type="button" className={primaryBtn} onClick={(e) => openMyStoresSheet(e.currentTarget)}>
            {NO_STORES.action}
          </button>
        </section>
      )}

      {phase === 'fallback' && reason && <FallbackState reason={reason} lines={checked} onRetry={() => start(lines, storeIds)} />}

      {phase !== 'fallback' && (
        <>
          {grouped.stores.length > 0 && (
            <Group id="stores" title={GROUP_COPY.stores} count={grouped.stores.reduce((n, s) => n + s.items.length, 0)}>
              <p className="font-body text-xs text-charcoal-soft">{ITEM_COPY.stockNote}</p>
              {grouped.stores.map(({ storeId, items }) => (
                <StoreBlock key={storeId} store={storeById.get(storeId) ?? null} items={items} onSwap={swap} />
              ))}
            </Group>
          )}
          {grouped.ships.length > 0 && (
            <ShipsGroup
              items={grouped.ships}
              signedIn={myStores.signedIn}
              variantPicks={variantPicks}
              onVariant={(productId, variantId) => setVariantPicks((v) => ({ ...v, [productId]: variantId }))}
              onSwap={swap}
            />
          )}
          {grouped.near.length > 0 && (
            <Group id="near" title={GROUP_COPY.near} count={grouped.near.length}>
              <ul className="flex flex-col divide-y divide-charcoal/10">
                {grouped.near.map((item) => (
                  <li key={item.row.index} className="py-3">
                    <ItemLine item={item} onSwap={swap}>
                      <NearDetails product={item.product} />
                    </ItemLine>
                  </li>
                ))}
              </ul>
            </Group>
          )}
          {grouped.open.length > 0 && (
            <Group id="open" title={GROUP_COPY.open} count={grouped.open.length}>
              <ul className="flex flex-col divide-y divide-charcoal/10">
                {grouped.open.map((row) => (
                  <li key={row.index} className="py-3" data-testid="still-open-row">
                    <OpenRow
                      row={row}
                      skipped={skipped.has(row.index)}
                      noStores={myStores.stores.length === 0}
                      onPick={(i) => pick(row, i)}
                      onSkip={() => skip(row)}
                      onRemove={() => remove(row)}
                    />
                  </li>
                ))}
              </ul>
            </Group>
          )}
          {checking && done < total && <LoadingRows count={Math.min(total - done, 4)} />}
          {(phase === 'done' || checking) && <p className="font-body text-xs text-charcoal-soft">{LIST_COPY.aiNote}</p>}
        </>
      )}
    </div>
  )
}

function EmptyState() {
  return (
    <div className="flex flex-col items-start gap-3 rounded-2xl bg-white p-6 ring-1 ring-charcoal/10">
      <h1 className="font-headline text-2xl text-brand-black">{LIST_STATES.emptyTitle}</h1>
      <p className="font-body text-base text-charcoal-soft">{LIST_STATES.emptyBody}</p>
      <Link href="/marketplace#shop-list" className={primaryBtn}>
        {LIST_STATES.emptyAction}
      </Link>
    </div>
  )
}

function FallbackState({ reason, lines, onRetry }: { reason: ListFallback; lines: readonly string[]; onRetry: () => void }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl bg-white p-5 ring-1 ring-charcoal/10" data-testid="list-fallback" data-reason={reason}>
      <p className="font-body text-base text-brand-black">
        {reason === 'limited' ? LIST_STATES.limited : reason === 'off' ? LIST_STATES.off : LIST_STATES.error}
      </p>
      <div className="flex flex-wrap gap-2">
        <Link href="/marketplace" className={primaryBtn}>
          {LIST_STATES.browse}
        </Link>
        {reason === 'error' && (
          <button type="button" className={smallBtn} onClick={onRetry}>
            {LIST_STATES.tryAgain}
          </button>
        )}
      </div>
      {lines.length > 0 && (
        <div>
          <h2 className="font-subhead text-sm font-semibold text-brand-black">{LIST_STATES.yourList}</h2>
          <ul className="mt-1 list-disc pl-5 font-body text-sm text-charcoal-soft" data-testid="list-kept">
            {lines.map((l, i) => (
              <li key={`${i}-${l}`}>{l}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function LoadingRows({ count }: { count: number }) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-xl bg-white p-3 ring-1 ring-charcoal/10">
          <div className="size-14 rounded-lg bg-charcoal/10 motion-safe:animate-pulse" />
          <div className="flex flex-1 flex-col gap-2">
            <div className="h-3 w-1/2 rounded bg-charcoal/10 motion-safe:animate-pulse" />
            <div className="h-3 w-1/3 rounded bg-charcoal/10 motion-safe:animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  )
}

/** A group: open on load, and it folds away on a phone. */
function Group({ id, title, count, header, children }: { id: string; title: string; count: number; header?: React.ReactNode; children: React.ReactNode }) {
  return (
    <details open className="group rounded-2xl bg-white ring-1 ring-charcoal/10" data-testid={`group-${id}`}>
      <summary className={cn('flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-3', focusRing)}>
        <h2 className="font-subhead text-lg font-semibold text-brand-black">
          {title} <span className="font-body text-sm font-normal text-charcoal-soft tabular-nums">({count})</span>
        </h2>
        <span aria-hidden="true" className="font-body text-sm text-charcoal-soft transition-transform group-open:rotate-180 motion-reduce:transition-none">
          ▾
        </span>
      </summary>
      <div className="flex flex-col gap-3 border-t border-charcoal/10 px-4 pb-4 pt-3">
        {header}
        {children}
      </div>
    </details>
  )
}

function Thumb({ product }: { product: ListProduct }) {
  return product.imageUrl ? (
    <Image
      src={product.imageUrl}
      alt=""
      width={56}
      height={56}
      unoptimized
      className="size-14 shrink-0 rounded-lg bg-cream object-cover"
    />
  ) : (
    <div className="size-14 shrink-0 rounded-lg bg-cream" aria-hidden="true" />
  )
}

function canSwap(row: ListRow): boolean {
  return (row.status === 'matched' || row.status === 'choices') && row.options.length > 1
}

/** One placed item: picture, name, brand, the list line it answers, Swap. */
function ItemLine({ item, onSwap, children }: { item: PlacedItem; onSwap: (row: ListRow) => void; children?: React.ReactNode }) {
  const { product, row } = item
  return (
    <div className="flex gap-3" data-testid="list-item">
      <Thumb product={product} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <Link href={productHref(product.slug)} className={cn('font-body text-[15px] font-semibold text-brand-black hover:text-amber', focusRing)}>
              {product.name}
            </Link>
            {product.brand && <p className="font-body text-sm text-charcoal-soft">{product.brand}</p>}
            <p className="font-body text-xs text-charcoal-soft">{ITEM_COPY.forLine(row.line)}</p>
          </div>
          {canSwap(row) && (
            <button type="button" className={smallBtn} onClick={() => onSwap(row)} aria-label={ITEM_COPY.swapLabel(row.line)}>
              {ITEM_COPY.swap}
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  )
}

function StoreBlock({ store, items, onSwap }: { store: MyStore | null; items: PlacedItem[]; onSwap: (row: ListRow) => void }) {
  const href = store
    ? directionsUrl({ name: store.name, street: store.address, city: store.city, state: store.state, lat: store.lat, lng: store.lng })
    : null
  return (
    <div className="rounded-xl ring-1 ring-charcoal/10" data-testid="store-block">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-charcoal/10 px-3 py-2">
        <p className="flex items-center gap-2 font-subhead text-base font-semibold text-brand-black">
          <Store className="size-4 text-amber" aria-hidden="true" />
          {store?.name ?? GROUP_COPY.stores}
        </p>
        {href && (
          <a href={href} target="_blank" rel="noopener noreferrer" className={linkCls}>
            {ITEM_COPY.directions}
          </a>
        )}
      </div>
      <ul className="flex flex-col divide-y divide-charcoal/10 px-3">
        {items.map((item) => {
          const tag = bestTag(item.product)
          const updated = tag?.kind === 'in_your_stores' ? tag.brandUpdatedAt : null
          const p = item.product
          const price =
            p.lowCents !== null && p.highCents !== null
              ? rangeText(p.lowCents, p.highCents)
              : p.priceCents !== null
                ? sellerPrice(p.priceCents)
                : null
          return (
            <li key={item.row.index} className="py-3">
              <ItemLine item={item} onSwap={onSwap}>
                <p className="font-body text-xs text-charcoal-soft">
                  {updated ? ITEM_COPY.reported(shortDate(updated)) : ITEM_COPY.reportedNoDate}
                </p>
                {price && <p className="font-body text-sm text-brand-black">{price}</p>}
              </ItemLine>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function ShipsGroup({
  items,
  signedIn,
  variantPicks,
  onVariant,
  onSwap,
}: {
  items: PlacedItem[]
  signedIn: boolean
  variantPicks: Record<string, string>
  onVariant: (productId: string, variantId: string) => void
  onSwap: (row: ListRow) => void
}) {
  const [busy, setBusy] = useState<string | null>(null)
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set())
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  const addOne = async (product: ListProduct) => {
    const v = chosenVariant(product, variantPicks[product.id])
    if (!v) return
    setBusy(product.id)
    setMessage(null)
    const r = await addVariant(v.id, signedIn)
    setBusy(null)
    if (r.ok) {
      setAdded((s) => new Set(s).add(v.id))
      setMessage({ kind: 'ok', text: r.lowered ? ITEM_COPY.lowered(r.quantity) : ITEM_COPY.addedAll(1) })
    } else setMessage({ kind: 'error', text: r.message })
  }

  const addAll = async () => {
    setBusy('all')
    setMessage(null)
    let ok = 0
    let failed = 0
    for (const { product } of items) {
      const v = chosenVariant(product, variantPicks[product.id])
      if (!v) {
        failed += 1
        continue
      }
      // One at a time, so a guest cart's line count stays right.
      const r = await addVariant(v.id, signedIn)
      if (r.ok) {
        ok += 1
        setAdded((s) => new Set(s).add(v.id))
      } else failed += 1
    }
    setBusy(null)
    setMessage(failed ? { kind: 'error', text: ITEM_COPY.someFailed } : { kind: 'ok', text: ITEM_COPY.addedAll(ok) })
  }

  const subtotal = shipsSubtotal(items, variantPicks)

  return (
    <Group
      id="ships"
      title={GROUP_COPY.ships}
      count={items.length}
      header={<p className="font-body text-sm text-charcoal-soft">{shipsHeader(items)}</p>}
    >
      <ul className="flex flex-col divide-y divide-charcoal/10">
        {items.map((item) => {
          const p = item.product
          const v = chosenVariant(p, variantPicks[p.id])
          const inStock = p.variants.filter((x) => x.available === null || x.available > 0)
          return (
            <li key={item.row.index} className="py-3">
              <ItemLine item={item} onSwap={onSwap}>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="flex items-center gap-1 font-body text-sm text-brand-black">
                    <Truck className="size-4 text-amber" aria-hidden="true" />
                    {v ? sellerPrice(v.priceCents) : null}
                  </span>
                  {inStock.length > 1 && (
                    <label className="flex items-center gap-2 font-body text-sm text-charcoal-soft">
                      {ITEM_COPY.option}
                      <select
                        value={v?.id ?? ''}
                        onChange={(e) => onVariant(p.id, e.target.value)}
                        className="min-h-[44px] rounded-lg border border-charcoal/20 bg-white px-2 font-body text-sm text-brand-black"
                      >
                        {inStock.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.label} · {sellerPrice(x.priceCents)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <button
                    type="button"
                    className={primaryBtn}
                    disabled={!v || busy !== null}
                    onClick={() => void addOne(p)}
                  >
                    {busy === p.id ? ITEM_COPY.adding : v && added.has(v.id) ? ITEM_COPY.inCart : ITEM_COPY.addToCart}
                  </button>
                </div>
                {p.shop && <p className="font-body text-xs text-charcoal-soft">{p.shop.name}</p>}
              </ItemLine>
            </li>
          )
        })}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-charcoal/10 pt-3">
        <p className="font-body text-base text-brand-black">
          {ITEM_COPY.subtotal} <span className="font-semibold tabular-nums">{sellerPrice(subtotal)}</span>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={CART_PATH} className={linkCls}>
            {ITEM_COPY.viewCart}
          </Link>
          <button type="button" className={primaryBtn} disabled={busy !== null} onClick={() => void addAll()}>
            {busy === 'all' ? ITEM_COPY.adding : ITEM_COPY.addAll}
          </button>
        </div>
      </div>
      <p role="status" aria-live="polite" className={cn('font-body text-sm', message?.kind === 'error' ? 'text-red-700' : 'text-charcoal-soft')}>
        {message?.text ?? ''}
      </p>
    </Group>
  )
}

function NearDetails({ product }: { product: ListProduct }) {
  const tag = bestTag(product)
  const miles = tag?.kind === 'near_you' ? tag.miles : null
  const hours = product.shop?.hours ? isOpenNow(product.shop.hours).label : null
  return (
    <div className="flex flex-col gap-0.5 font-body text-sm text-charcoal-soft">
      {product.shop && (
        <p className="flex flex-wrap items-center gap-x-2">
          <MapPin className="size-4 text-amber" aria-hidden="true" />
          <span className="text-brand-black">{ITEM_COPY.pickupFrom(product.shop.name)}</span>
          {miles !== null && <span>· {distanceLabel(miles)}</span>}
        </p>
      )}
      {hours && <p>{hours}</p>}
      <p className="flex flex-wrap items-center gap-x-3">
        <span>{ITEM_COPY.seePrice}</span>
        {product.shop && (
          <Link href={product.shop.href} className={linkCls}>
            {ITEM_COPY.visitShop}
          </Link>
        )}
      </p>
    </div>
  )
}

function OpenRow({
  row,
  skipped,
  noStores,
  onPick,
  onSkip,
  onRemove,
}: {
  row: ListRow
  skipped: boolean
  noStores: boolean
  onPick: (i: number) => void
  onSkip: () => void
  onRemove: () => void
}) {
  const removeBtn = (
    <button type="button" className={smallBtn} onClick={onRemove}>
      {OPEN_COPY.remove}
    </button>
  )
  if (row.status === 'choices' && !skipped) {
    return (
      <fieldset className="flex flex-col gap-2">
        <legend className="font-body text-[15px] font-semibold text-brand-black">{row.question}</legend>
        <div className="flex flex-wrap gap-2">
          {row.options.map((p, i) => (
            <button key={p.id} type="button" className={smallBtn} onClick={() => onPick(i)}>
              {p.brand ? `${p.name} · ${p.brand}` : p.name}
            </button>
          ))}
          <button type="button" className={cn(smallBtn, 'border-transparent text-charcoal-soft')} onClick={onSkip}>
            {OPEN_COPY.skip}
          </button>
        </div>
      </fieldset>
    )
  }
  if (row.status === 'not_here') {
    return (
      <div className="flex flex-col gap-2">
        <p className="font-body text-[15px] font-semibold text-brand-black">{row.line}</p>
        <p className="font-body text-sm text-charcoal-soft">
          {OPEN_COPY.notHere}{' '}
          <Link href={productHref(row.product.slug)} className={linkCls}>
            {OPEN_COPY.seeWhere}
          </Link>
        </p>
        <div className="flex flex-wrap gap-2">
          {noStores && (
            <button type="button" className={smallBtn} onClick={(e) => openMyStoresSheet(e.currentTarget)}>
              {OPEN_COPY.pickStores}
            </button>
          )}
          {removeBtn}
        </div>
      </div>
    )
  }
  if (row.status === 'choices') {
    return (
      <div className="flex flex-col gap-2">
        <p className="font-body text-[15px] font-semibold text-brand-black">{row.line}</p>
        <p className="font-body text-sm text-charcoal-soft">{OPEN_COPY.skipped}</p>
        <div className="flex flex-wrap gap-2">{removeBtn}</div>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2" data-testid="no-match-row">
      <p className="font-body text-[15px] font-semibold text-brand-black">{row.line}</p>
      <p className="font-body text-sm text-charcoal-soft">
        {OPEN_COPY.noMatch} {OPEN_COPY.noMatchNote}
      </p>
      <div className="flex flex-wrap gap-2">
        <SuggestBrandButton department={null} departmentLabel={null} />
        {removeBtn}
      </div>
    </div>
  )
}
