'use client'

// Ticket 218: Shop My List. The working list (215) checked by Cue, one row at
// a time, then grouped by where the shopper buys each item.
//
// Ticket 407 (round 8b "B, Mapped"): the results read like a trip.
//   * Groups in this order: In Your Stores, Near You, Ships to You, We Don't
//     Have These Yet (LIST_GROUP_ORDER).
//   * "{found} of {total} Found · {N} Stops Near You · {M} Can Ship to You"
//     with Add {N} to Cart and Save This List under it.
//   * In Your Stores rows carry the 406 freshness line and Tell Us It's Not
//     There. Near You is one block per shop, fewest stops first.
//   * The 406 map: pins are the stores in In Your Stores and Near You. On a
//     phone it sits right after those two groups; from 1024px it is sticky in
//     the right column.
//   * We Don't Have These Yet shows 2 rows, then Show {N} More.
//   * A one-item list reads like a search: the product, its stores, the map.
//   * Back from a product page shows the same results (listResults, this
//     tab only), and a saved list opens by its own link (?saved=<id>).
//
// Unchanged from 218/219:
//   * Before the first check the My Stores sheet opens once, for a shopper
//     with no stores who hasn't tapped Not Now (214's askForMyStores).
//   * Cue never adds to the cart. Add to Cart and Add {N} to Cart are the
//     shopper's taps, through the same /api/cart/items as the product page.
//   * The list stays on this device whatever happens: a limit, the kill
//     switch or an error only change what this page says.

import Image from 'next/image'
import Link from 'next/link'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { AlertTriangle, MapPin, Store, Truck } from 'lucide-react'

import { ProductMap } from '@/components/marketplace/map/ProductMap'
import type { AddItem } from '@/components/marketplace/map/StoreSheet'
import { useWide } from '@/components/marketplace/map/useWide'
import { GoldBrandMark } from '@/components/ui/gold-brand-mark'
import { SuggestBrandButton } from '@/components/marketplace/department/SuggestBrandForm'
import { NO_STORES } from '@/components/marketplace/department/copy'
import { listMapStores, listPriceText } from '@/lib/ai/cue/listMap'
import { readListResults, writeListResults, type KeptResults } from '@/lib/ai/cue/listResults'
import {
  bestTag,
  chosenVariant,
  currentProduct,
  decodeListEvent,
  groupRows,
  LIST_GROUP_ORDER,
  nearStops,
  openShown,
  shipsHeader,
  shipsSubtotal,
  summaryLine,
  type ListFallback,
  type ListGroup,
  type ListProduct,
  type ListRow,
  type NearStop,
  type PlacedItem,
} from '@/lib/ai/cue/shopList'
import { directionsUrl } from '@/lib/listings/directions'
import { isOpenNow } from '@/lib/listings/openStatus'
import { CART_PATH } from '@/lib/marketplace/cart/constants'
import { addVariant } from '@/lib/marketplace/cart/addVariant'
import { freshnessLine, hasPoint } from '@/lib/marketplace/map/storeMap'
import { askForMyStores, openMyStoresSheet, useMyStores } from '@/lib/marketplace/myStores/client'
import { reportThanks } from '@/lib/marketplace/nearYouShared'
import { itemsFromRows, savedPick, savedVariantPicks } from '@/lib/marketplace/savedLists/fromRows'
import { activeFor, readActiveList, writeActiveList, type ActiveList } from '@/lib/marketplace/savedLists/shared'
import { distanceLabel, type MyStore } from '@/lib/marketplace/myStores/shared'
import { productHref, sellerPrice } from '@/lib/marketplace/shopItem'
import { removeFromWorkingList, writeWorkingList } from '@/lib/marketplace/workingList'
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
const amberBtn = cn(
  'inline-flex min-h-[44px] items-center justify-center rounded-full border border-amber bg-white px-4 font-body text-sm font-semibold text-amber hover:bg-amber hover:text-white',
  focusRing
)
const primaryBtn = cn(
  'inline-flex min-h-[44px] items-center justify-center rounded-full bg-amber px-5 font-body text-sm font-semibold text-white hover:bg-brand-black disabled:opacity-60',
  focusRing
)
const reportBtn = cn(
  'inline-flex min-h-[44px] items-center rounded-full px-1 font-body text-xs font-semibold text-charcoal underline-offset-2 hover:underline disabled:opacity-60',
  focusRing
)

type Phase = 'waiting' | 'checking' | 'done' | 'fallback'
type SendState = 'sending' | 'done' | 'failed'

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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The saved list in ?saved=<id> (407), or null. */
function savedParam(): string | null {
  if (typeof window === 'undefined') return null
  const id = new URLSearchParams(window.location.search).get('saved')
  return id && UUID.test(id) ? id : null
}

/** Ships to You's cart taps, shared by the row buttons and Add {N} to Cart. */
function useListCart(items: readonly PlacedItem[], signedIn: boolean, variantPicks: Record<string, string>) {
  const [busy, setBusy] = useState<string | null>(null)
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set())
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string; where: 'top' | 'ships' } | null>(null)

  const addOne = async (product: ListProduct) => {
    const v = chosenVariant(product, variantPicks[product.id])
    if (!v) return
    setBusy(product.id)
    setMessage(null)
    const r = await addVariant(v.id, signedIn, ITEM_COPY.failed)
    setBusy(null)
    if (r.ok) {
      setAdded((s) => new Set(s).add(v.id))
      setMessage({ kind: 'ok', text: r.lowered ? ITEM_COPY.lowered(r.quantity) : ITEM_COPY.addedAll(1), where: 'ships' })
    } else setMessage({ kind: 'error', text: r.message, where: 'ships' })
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
      const r = await addVariant(v.id, signedIn, ITEM_COPY.failed)
      if (r.ok) {
        ok += 1
        setAdded((s) => new Set(s).add(v.id))
      } else failed += 1
    }
    setBusy(null)
    setMessage(
      failed ? { kind: 'error', text: ITEM_COPY.someFailed, where: 'top' } : { kind: 'ok', text: ITEM_COPY.addedAll(ok), where: 'top' }
    )
  }

  const addable = items.filter(({ product }) => chosenVariant(product, variantPicks[product.id]) !== null).length
  return { busy, added, message, addOne, addAll, addable }
}

type ListCart = ReturnType<typeof useListCart>

export function ShopMyList() {
  const lines = useWorkingList()
  const myStores = useMyStores()
  const mounted = useInBrowser()
  const wide = useWide()
  const [savedLoad, setSavedLoad] = useState<'none' | 'loading'>(() => (savedParam() ? 'loading' : 'none'))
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
  const [openExpanded, setOpenExpanded] = useState(false)
  // Stockist rows reported from this page: id → when. Sends: id → state.
  const [reported, setReported] = useState<Record<string, string>>({})
  const [sends, setSends] = useState<Record<string, SendState>>({})
  const abort = useRef<AbortController | null>(null)
  const savedStarted = useRef(false)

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
      setOpenExpanded(false)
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

  const restore = useCallback((kept: KeptResults) => {
    setChecked(kept.checked)
    setCheckedStores(kept.stores)
    setTotal(kept.checked.length)
    setRows(kept.rows)
    setPicks(kept.picks)
    setRemoved(new Set(kept.removed))
    setSkipped(new Set(kept.skipped))
    setVariantPicks(kept.variantPicks)
    setReported(kept.reported)
    setPhase('done')
    setAsked(true)
  }, [])

  // A saved list opened by its link (407): load it into the working list,
  // unless Shop Again on the account page already did.
  useEffect(() => {
    if (savedLoad !== 'loading' || savedStarted.current) return
    savedStarted.current = true
    const id = savedParam()
    void (async () => {
      if (id && readActiveList()?.id !== id) {
        try {
          const res = await fetch(`/api/marketplace/lists/${encodeURIComponent(id)}/shop`, { method: 'POST' })
          if (res.ok) {
            const body = (await res.json()) as { data?: { list?: ActiveList } }
            const list = body.data?.list
            if (list && Array.isArray(list.items)) {
              writeWorkingList(list.items.map((i) => i.text))
              writeActiveList(list)
            }
          }
        } catch {
          // Not signed in or gone: the working list on this device stays.
        }
      }
      setSavedLoad('none')
    })()
  }, [savedLoad])

  // Before the first results: the same check kept from a moment ago (407),
  // else the My Stores sheet, once (214).
  useEffect(() => {
    if (!mounted || asked || lines.length === 0 || savedLoad !== 'none') return
    const kept = readListResults(lines)
    if (kept) {
      if (myStores.status !== 'ready') return
      const t = setTimeout(() => restore(kept), 0)
      return () => clearTimeout(t)
    }
    let live = true
    void askForMyStores().finally(() => {
      if (live) setAsked(true)
    })
    return () => {
      live = false
    }
  }, [mounted, asked, lines, savedLoad, myStores.status, restore])

  // Then the check, as soon as the sheet is closed.
  useEffect(() => {
    if (!asked || phase !== 'waiting' || lines.length === 0) return
    if (myStores.status !== 'ready' || myStores.sheetOpen) return
    // Next tick: a sheet that is about to open gets its turn first.
    const t = setTimeout(() => start(lines, storeIds), 0)
    return () => clearTimeout(t)
  }, [asked, phase, lines, myStores.status, myStores.sheetOpen, storeIds, start])

  // Keep the finished check for Back (407).
  useEffect(() => {
    if (phase !== 'done' || rows.length === 0) return
    writeListResults({
      lines: [...lines],
      checked: [...checked],
      stores: [...checkedStores],
      rows,
      picks,
      removed: [...removed],
      skipped: [...skipped],
      variantPicks,
      reported,
    })
  }, [phase, lines, checked, checkedStores, rows, picks, removed, skipped, variantPicks, reported])

  const storeById = useMemo(() => new Map(myStores.stores.map((s) => [s.id, s])), [myStores.stores])
  const grouped = useMemo(() => groupRows(rows, picks, removed, storeIds), [rows, picks, removed, storeIds])
  const stops = useMemo(() => nearStops(grouped.near), [grouped.near])
  const mapStores = useMemo(() => listMapStores(grouped, myStores.stores), [grouped, myStores.stores])
  const hasMap = mapStores.some(hasPoint)
  const cart = useListCart(grouped.ships, myStores.signedIn, variantPicks)
  const checking = phase === 'checking'
  const saveItems = useMemo(
    () => (phase === 'done' ? itemsFromRows(rows, picks, removed, variantPicks) : []),
    [phase, rows, picks, removed, variantPicks]
  )
  const activeList = useMemo(() => (mounted && phase === 'done' ? activeFor(readActiveList(), checked) : null), [mounted, phase, checked])

  if (!mounted || savedLoad === 'loading') return <div className="min-h-[60vh]" aria-hidden="true" />

  if (lines.length === 0 && phase === 'waiting') {
    return <EmptyState />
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
  const addFromMap: AddItem = async (item) => {
    if (!item.variantId) return
    const r = await addVariant(item.variantId, myStores.signedIn, ITEM_COPY.failed)
    if (!r.ok) throw new Error(r.message)
  }

  const storesChanged = phase === 'done' && myStores.status === 'ready' && !sameIds(storeIds, checkedStores)
  const storeNames = myStores.stores.map((s) => s.name).join(', ')
  const done = rows.length
  // A one-item list reads like a search (407): no group headings.
  const single = checked.length === 1
  const singleRow = single ? rows.find((r) => !removed.has(r.index)) : undefined
  const singleProduct = singleRow ? currentProduct(singleRow, picks[singleRow.index]) : null
  const twoCol = wide && hasMap && phase !== 'fallback'
  const shipsCount = grouped.ships.length

  const map = hasMap ? (
    <ProductMap
      stores={mapStores}
      onAdd={addFromMap}
      stockNote={grouped.stores.length === 0}
      mapClassName={twoCol ? 'h-[min(560px,calc(100vh-11rem))]' : 'h-[300px]'}
      sheetPlacement="below"
    />
  ) : null

  const groupNode = (g: ListGroup) => {
    if (g === 'stores' && grouped.stores.length > 0) {
      return (
        <Group key={g} id="stores" title={GROUP_COPY.stores} count={grouped.stores.reduce((n, s) => n + s.items.length, 0)} bare={single}>
          <p className="font-body text-xs text-charcoal-soft">{ITEM_COPY.stockNote}</p>
          {grouped.stores.map(({ storeId, items }) => (
            <StoreBlock
              key={storeId}
              store={storeById.get(storeId) ?? null}
              items={items}
              onSwap={swap}
              reported={reported}
              sends={sends}
              onReport={(id) => void report(id)}
            />
          ))}
        </Group>
      )
    }
    if (g === 'near' && stops.length > 0) {
      return (
        <Group key={g} id="near" title={GROUP_COPY.near} count={grouped.near.length} bare={single}>
          {stops.map((stop) => (
            <NearStopBlock key={stop.shop.id} stop={stop} onSwap={swap} />
          ))}
        </Group>
      )
    }
    if (g === 'ships' && shipsCount > 0) {
      return (
        <ShipsGroup
          key={g}
          items={grouped.ships}
          cart={cart}
          bare={single}
          variantPicks={variantPicks}
          onVariant={(productId, variantId) => setVariantPicks((v) => ({ ...v, [productId]: variantId }))}
          onSwap={swap}
        />
      )
    }
    if (g === 'open' && grouped.open.length > 0) {
      const { shown, more } = openShown(grouped.open, openExpanded)
      return (
        <Group key={g} id="open" title={GROUP_COPY.open} count={grouped.open.length} bare={single}>
          <ul className="flex flex-col divide-y divide-charcoal/10">
            {shown.map((row) => (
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
          {more > 0 && (
            <button type="button" className={cn(smallBtn, 'self-start')} onClick={() => setOpenExpanded(true)}>
              {OPEN_COPY.showMore(more)}
            </button>
          )}
        </Group>
      )
    }
    return null
  }

  const results = (
    <div className="flex min-w-0 flex-col gap-6">
      {LIST_GROUP_ORDER.map((g) => (
        <Fragment key={g}>
          {groupNode(g)}
          {/* On a phone the map follows the store groups (407). */}
          {g === 'near' && !twoCol && map}
        </Fragment>
      ))}
      {checking && done < total && <LoadingRows count={Math.min(total - done, 4)} />}
      {(phase === 'done' || checking) && <p className="font-body text-xs text-charcoal-soft">{LIST_COPY.aiNote}</p>}
    </div>
  )

  return (
    <div className="flex w-full flex-col gap-6">
      <header className="flex max-w-3xl flex-col gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-black">
            <GoldBrandMark className="size-5" title="Cue" />
          </span>
          <h1 className="font-headline text-2xl text-brand-black md:text-3xl">{LIST_COPY.title}</h1>
        </div>
        {single && singleProduct && <ProductStrip product={singleProduct} />}
        {phase === 'done' && !single && (
          <p className="font-subhead text-lg font-semibold text-brand-black" data-testid="list-summary">
            {summaryLine(grouped)}
          </p>
        )}
        {phase === 'done' && myStores.status === 'ready' && (
          <div className="flex flex-wrap items-start gap-3" data-testid="list-actions">
            {cart.addable > 0 && (
              <button type="button" className={primaryBtn} disabled={cart.busy !== null} onClick={() => void cart.addAll()}>
                {cart.busy === 'all' ? ITEM_COPY.adding : ITEM_COPY.addAll(cart.addable)}
              </button>
            )}
            <div className="min-w-0 flex-1 basis-60">
              <SaveListPanel items={saveItems} signedIn={myStores.signedIn} active={activeList} />
            </div>
            <p
              role="status"
              aria-live="polite"
              className={cn('basis-full font-body text-sm', cart.message?.kind === 'error' ? 'text-red-700' : 'text-charcoal-soft')}
            >
              {cart.message?.where === 'top' ? cart.message.text : ''}
            </p>
          </div>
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
          className="flex max-w-3xl flex-col items-start gap-2 rounded-2xl bg-white p-4 ring-1 ring-charcoal/10 sm:flex-row sm:items-center sm:justify-between"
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

      {/* From 1024px: the results on the left, the map sticky on the right. */}
      {phase !== 'fallback' && (
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-7">{results}</div>
          {twoCol && <div className="sticky top-24 min-w-0 lg:col-span-5">{map}</div>}
        </div>
      )}
    </div>
  )
}

function EmptyState() {
  return (
    <div className="flex max-w-3xl flex-col items-start gap-3 rounded-2xl bg-white p-6 ring-1 ring-charcoal/10">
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
    <section className="flex max-w-3xl flex-col gap-4 rounded-2xl bg-white p-5 ring-1 ring-charcoal/10" data-testid="list-fallback" data-reason={reason}>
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

/**
 * A group: open on load, and it folds away on a phone. Bare (a one-item
 * list, 407): no heading, just the rows.
 */
function Group({
  id,
  title,
  count,
  header,
  bare = false,
  children,
}: {
  id: string
  title: string
  count: number
  header?: React.ReactNode
  bare?: boolean
  children: React.ReactNode
}) {
  if (bare) {
    return (
      <div className="flex flex-col gap-3" data-testid={`group-${id}`}>
        {header}
        {children}
      </div>
    )
  }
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

function Thumb({ product, size = 56 }: { product: ListProduct; size?: 56 | 80 }) {
  const cls = size === 80 ? 'size-20' : 'size-14'
  return product.imageUrl ? (
    <Image
      src={product.imageUrl}
      alt=""
      width={size}
      height={size}
      unoptimized
      className={cn(cls, 'shrink-0 rounded-lg bg-cream object-cover')}
    />
  ) : (
    <div className={cn(cls, 'shrink-0 rounded-lg bg-cream')} aria-hidden="true" />
  )
}

/** A one-item list's product, above its stores (407). */
function ProductStrip({ product }: { product: ListProduct }) {
  const price = listPriceText(product)
  return (
    <div className="flex items-center gap-4 rounded-2xl bg-white p-3 ring-1 ring-charcoal/10" data-testid="list-product-strip">
      <Thumb product={product} size={80} />
      <div className="min-w-0 flex-1">
        <p className="font-body text-xs font-semibold uppercase tracking-wide text-charcoal-soft">{LIST_COPY.showing}</p>
        <Link href={productHref(product.slug)} className={cn('font-subhead text-lg font-semibold text-brand-black hover:text-amber', focusRing)}>
          {product.name}
        </Link>
        {product.brand && <p className="font-body text-sm text-charcoal-soft">{product.brand}</p>}
      </div>
      {price && <p className="shrink-0 font-body text-base font-semibold text-brand-black tabular-nums">{price}</p>}
    </div>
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

function StoreBlock({
  store,
  items,
  onSwap,
  reported,
  sends,
  onReport,
}: {
  store: MyStore | null
  items: PlacedItem[]
  onSwap: (row: ListRow) => void
  reported: Record<string, string>
  sends: Record<string, SendState>
  onReport: (stockistId: string) => void
}) {
  const href = store
    ? directionsUrl({ name: store.name, street: store.address, city: store.city, state: store.state, lat: store.lat, lng: store.lng })
    : null
  return (
    <div className="rounded-xl bg-white ring-1 ring-charcoal/10" data-testid="store-block">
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
          const p = item.product
          const tag = bestTag(p)
          const t = tag?.kind === 'in_your_stores' ? tag : null
          const stockistId = t?.stockistId ?? null
          const reportedAt = (stockistId ? reported[stockistId] : undefined) ?? t?.reportedAt ?? null
          const fresh = freshnessLine({ brandUpdatedAt: t?.brandUpdatedAt ?? null, reportedAt })
          const warn = fresh.kind !== 'current'
          const send = stockistId ? sends[stockistId] : undefined
          const price = listPriceText(p)
          return (
            <li key={item.row.index} className="py-3" data-testid="store-row" data-freshness={fresh.kind}>
              <ItemLine item={item} onSwap={onSwap}>
                <p className={cn('inline-flex items-center gap-1 font-body text-xs', warn ? 'font-semibold text-amber' : 'text-charcoal-soft')}>
                  {warn && <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />}
                  {fresh.text}
                </p>
                {price && <p className="font-body text-sm text-brand-black">{price}</p>}
                {stockistId && send === 'done' ? (
                  <p role="status" className="font-body text-xs text-charcoal-soft">
                    {reportThanks(p.brand ?? p.name)}
                  </p>
                ) : (
                  stockistId &&
                  reportedAt === null && (
                    <button
                      type="button"
                      className={cn(reportBtn, 'self-start')}
                      disabled={send === 'sending'}
                      onClick={() => onReport(stockistId)}
                      aria-label={`${ITEM_COPY.notThere}: ${p.name}${store ? `, ${store.name}` : ''}`}
                    >
                      {send === 'sending' ? ITEM_COPY.sending : ITEM_COPY.notThere}
                    </button>
                  )
                )}
                {send === 'failed' && (
                  <p role="alert" className="font-body text-xs text-red-700">
                    {ITEM_COPY.reportFailed}
                  </p>
                )}
              </ItemLine>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** One Near You shop and the list items it has (407). */
function NearStopBlock({ stop, onSwap }: { stop: NearStop; onSwap: (row: ListRow) => void }) {
  const hours = stop.shop.hours ? isOpenNow(stop.shop.hours).label : null
  return (
    <div className="rounded-xl bg-white ring-1 ring-charcoal/10" data-testid="near-stop">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-charcoal/10 px-3 py-2">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-subhead text-base font-semibold text-brand-black">
            <MapPin className="size-4 text-amber" aria-hidden="true" />
            {stop.shop.name}
          </p>
          <p className="font-body text-xs text-charcoal-soft">
            {[ITEM_COPY.pickupAtShop, stop.miles !== null ? distanceLabel(stop.miles) : null, hours].filter(Boolean).join(' · ')}
          </p>
        </div>
        <Link href={stop.shop.href} className={linkCls}>
          {ITEM_COPY.visitShop}
        </Link>
      </div>
      <ul className="flex flex-col divide-y divide-charcoal/10 px-3">
        {stop.items.map((item) => (
          <li key={item.row.index} className="py-3">
            <ItemLine item={item} onSwap={onSwap}>
              <p className="font-body text-xs text-charcoal-soft">{ITEM_COPY.seePrice}</p>
            </ItemLine>
          </li>
        ))}
      </ul>
    </div>
  )
}

function ShipsGroup({
  items,
  cart,
  bare,
  variantPicks,
  onVariant,
  onSwap,
}: {
  items: PlacedItem[]
  cart: ListCart
  bare: boolean
  variantPicks: Record<string, string>
  onVariant: (productId: string, variantId: string) => void
  onSwap: (row: ListRow) => void
}) {
  const subtotal = shipsSubtotal(items, variantPicks)
  const { busy, added, message } = cart

  return (
    <Group
      id="ships"
      title={GROUP_COPY.ships}
      count={items.length}
      bare={bare}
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
                  <button type="button" className={primaryBtn} disabled={!v || busy !== null} onClick={() => void cart.addOne(p)}>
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
        <Link href={CART_PATH} className={linkCls}>
          {ITEM_COPY.viewCart}
        </Link>
      </div>
      <p role="status" aria-live="polite" className={cn('font-body text-sm', message?.kind === 'error' ? 'text-red-700' : 'text-charcoal-soft')}>
        {message?.where === 'ships' ? message.text : ''}
      </p>
    </Group>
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
    <button type="button" className={amberBtn} onClick={onRemove}>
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
        <SuggestBrandButton department={null} departmentLabel={null} tone="amber" />
        {removeBtn}
      </div>
    </div>
  )
}
