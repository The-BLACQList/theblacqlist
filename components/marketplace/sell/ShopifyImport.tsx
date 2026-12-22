'use client'

// =============================================================================
// Bring Your Shopify Products (ticket 360; Shop round 2, 2f)
// =============================================================================
// Three steps on one page: pick a way in (store link or CSV), tick products,
// then watch them land as drafts. The CSV is read here in the browser, so
// the file itself never leaves the device. Imports run one product per call,
// 3 at a time, so a slow photo never holds up the rest.
// =============================================================================

import { useRef, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ArrowRight, Check, FileSpreadsheet, Link2, Loader2, Package, RotateCcw } from 'lucide-react'

import { cn } from '@/lib/utils'
import { actionName } from '@/components/account/refresh/look'
import { useLookNew } from '@/components/signed-in/LookNew'
import { Tag } from '@/components/signed-in/kit/Tag'
import {
  N_BODY,
  N_CARD,
  N_H2,
  N_HINT,
  N_INPUT,
  N_LABEL,
  N_LINK,
  N_NOTE,
  N_PRIMARY,
  N_PROBLEM,
  N_SECONDARY,
} from '@/components/signed-in/shop/look'
import {
  existingImportsAction,
  guessDepartmentsAction,
  importShopifyProductAction,
  readShopifyStoreAction,
} from '@/lib/actions/marketplace/shopifyImport'
import { DEPARTMENT_LABELS } from '@/lib/marketplace/departments'
import { departmentFor, guessDepartmentType } from '@/lib/marketplace/import/guessDepartment'
import { CSV_MAX_BYTES, IMPORT_MAX_PRODUCTS, countLine, parseShopifyCsv } from '@/lib/marketplace/import/shopify'
import { AI_DEPARTMENT_MAX_ITEMS, LOOK_LABELS, type ImportedProduct } from '@/lib/marketplace/import/types'
import type { ExistingState, ImportOneResult } from '@/lib/marketplace/import/shopifyImport'

type Page = { id: string; name: string; room: number | null }

interface Props {
  pages: Page[]
  defaultListingId: string
}

type Source =
  | { kind: 'link'; link: string; page: number; more: boolean; matchesPage: boolean }
  | { kind: 'csv'; fileName: string }

type Row = ImportedProduct & { existing: ExistingState | null }

const AT_ONCE = 3

const GOLD_BUTTON = `inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-amber-gold px-6 font-subhead text-sm font-bold text-brand-black transition-colors hover:bg-light-gold disabled:cursor-not-allowed disabled:opacity-50 ${N_PRIMARY}`
const QUIET_BUTTON = `inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-charcoal/15 bg-white px-5 font-subhead text-sm font-semibold text-brand-black transition-colors hover:bg-off-white disabled:cursor-not-allowed disabled:opacity-50 ${N_SECONDARY}`

function money(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`
}

function priceLabel(p: ImportedProduct): string {
  const prices = p.variants.map((v) => v.priceCents).filter((c): c is number => c !== null)
  if (prices.length === 0) return 'No Price Yet'
  const low = Math.min(...prices)
  return new Set(prices).size > 1 ? `From ${money(low)}` : money(low)
}

/** Shopify's CDN resizes on the fly, so the checklist asks for a small copy. */
function thumb(src: string): string {
  return `${src}${src.includes('?') ? '&' : '?'}width=200`
}

/** "Home & Kitchen · Candles & Home Fragrance", or null for the owner to pick. */
function departmentLine(p: ImportedProduct): string | null {
  const g = departmentFor(p)
  return g ? `${DEPARTMENT_LABELS[g.department]} · ${g.productType}` : null
}

/** "We Filled Department and Type for 40 of 48. Check Them in Each Product." */
function filledLine(list: readonly ImportedProduct[]): string | null {
  if (list.length === 0) return null
  const filled = list.filter((p) => departmentFor(p) !== null).length
  if (filled === 0) return null
  return `We Filled Department and Type for ${filled} of ${list.length}. Check Them in Each Product.`
}

/** Store products the owner can't bring in start unticked. */
function startsTicked(r: Row): boolean {
  return !r.hiddenInStore && r.existing !== 'in_shop'
}

export function ShopifyImport({ pages, defaultListingId }: Props) {
  const lookNew = useLookNew()
  const [listingId, setListingId] = useState(defaultListingId)
  const page: Page = pages.find((p) => p.id === listingId) ?? pages[0] ?? { id: listingId, name: '', room: 0 }

  const [link, setLink] = useState('')
  const [busy, setBusy] = useState<'link' | 'csv' | 'more' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [source, setSource] = useState<Source | null>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [ticked, setTicked] = useState<Set<string>>(new Set())

  const [phase, setPhase] = useState<'pick' | 'running' | 'done'>('pick')
  const [results, setResults] = useState<ImportOneResult[]>([])
  const [stopped, setStopped] = useState<string | null>(null)
  const [left, setLeft] = useState(0)
  const stopRef = useRef(false)
  const [sorting, setSorting] = useState(false)
  const askRef = useRef(0)

  /**
   * Products the words didn't place go to the AI once, in the background.
   * The checklist fills in as the answer lands; nothing waits on it.
   */
  async function askAi(list: Row[]) {
    const unplaced = list
      .filter((r) => r.existing !== 'in_shop' && !r.aiGuess && !guessDepartmentType(r))
      .slice(0, AI_DEPARTMENT_MAX_ITEMS)
    if (unplaced.length === 0) return
    const ask = ++askRef.current
    setSorting(true)
    try {
      const guesses = await guessDepartmentsAction(
        listingId,
        unplaced.map((r) => ({
          name: r.name,
          productType: r.productType,
          category: r.category,
          tags: r.tags,
          description: r.description.slice(0, 400),
        }))
      )
      if (ask !== askRef.current) return
      const byHandle = new Map(unplaced.map((r, i) => [r.handle, guesses[i] ?? null] as const))
      setRows((cur) => cur.map((r) => (byHandle.get(r.handle) ? { ...r, aiGuess: byHandle.get(r.handle)! } : r)))
    } catch {
      // No guess: the owner picks Department and Type in the editor.
    } finally {
      if (ask === askRef.current) setSorting(false)
    }
  }

  const newTicked = rows.filter((r) => ticked.has(r.handle) && r.existing !== 'draft').length
  const roomLeft = page.room === null ? Infinity : page.room - newTicked
  const tickable = rows.filter((r) => r.existing !== 'in_shop')

  function canTick(r: Row): boolean {
    if (r.existing === 'in_shop') return false
    if (ticked.has(r.handle)) return true
    if (ticked.size >= IMPORT_MAX_PRODUCTS) return false
    return r.existing === 'draft' || roomLeft > 0
  }

  /** Ticks the default set, in list order, up to the plan's room and the 250 cap. */
  function defaultTicks(list: Row[], keep: Set<string> = new Set()): Set<string> {
    const next = new Set(keep)
    let room = page.room === null ? Infinity : page.room - list.filter((r) => next.has(r.handle) && r.existing !== 'draft').length
    for (const r of list) {
      if (next.size >= IMPORT_MAX_PRODUCTS) break
      if (next.has(r.handle) || !startsTicked(r)) continue
      if (r.existing !== 'draft') {
        if (room <= 0) continue
        room -= 1
      }
      next.add(r.handle)
    }
    return next
  }

  function reset() {
    askRef.current += 1
    setSorting(false)
    setSource(null)
    setRows([])
    setTicked(new Set())
    setResults([])
    setStopped(null)
    setError(null)
    setPhase('pick')
  }

  async function readLink(pageNo: number) {
    setError(null)
    setBusy(pageNo === 1 ? 'link' : 'more')
    const typed = pageNo === 1 ? link : source?.kind === 'link' ? source.link : link
    try {
      const res = await readShopifyStoreAction(listingId, typed, pageNo)
      if (!res.ok) {
        setError(res.error)
        return
      }
      const incoming: Row[] = res.products.map((p) => ({ ...p, existing: res.existing[p.handle] ?? null }))
      if (pageNo === 1 && incoming.length === 0) {
        setError('That store has no products we can read. Upload your Shopify CSV instead.')
        return
      }
      const seen = new Set(pageNo === 1 ? [] : rows.map((r) => r.handle))
      const merged = [...(pageNo === 1 ? [] : rows), ...incoming.filter((r) => !seen.has(r.handle))]
      setRows(merged)
      setTicked(defaultTicks(merged, pageNo === 1 ? new Set() : ticked))
      setSource({ kind: 'link', link: typed, page: pageNo, more: res.more, matchesPage: res.matchesPage })
      void askAi(incoming.filter((r) => !seen.has(r.handle)))
    } catch {
      setError('Something went wrong. Try again in a moment.')
    } finally {
      setBusy(null)
    }
  }

  async function readCsv(file: File) {
    setError(null)
    if (file.size > CSV_MAX_BYTES) {
      setError('That file is over 5 MB. In Shopify, export fewer products at a time.')
      return
    }
    setBusy('csv')
    try {
      const parsed = parseShopifyCsv(await file.text())
      if ('error' in parsed) {
        setError(parsed.error)
        return
      }
      if (parsed.products.length === 0) {
        setError('That file has no products in it. Export again from Shopify and try once more.')
        return
      }
      const existing = await existingImportsAction(
        listingId,
        parsed.products.map((p) => p.handle)
      )
      if ('error' in existing && typeof existing.error === 'string') {
        setError(existing.error)
        return
      }
      const states = existing as Record<string, ExistingState>
      const list: Row[] = parsed.products.map((p) => ({ ...p, existing: states[p.handle] ?? null }))
      setRows(list)
      setTicked(defaultTicks(list))
      setSource({ kind: 'csv', fileName: file.name })
      void askAi(list)
    } catch {
      setError("We couldn't open that file. Export it again from Shopify and try once more.")
    } finally {
      setBusy(null)
    }
  }

  function toggle(r: Row) {
    if (!canTick(r)) return
    setTicked((cur) => {
      const next = new Set(cur)
      if (next.has(r.handle)) next.delete(r.handle)
      else next.add(r.handle)
      return next
    })
  }

  async function runImport() {
    const queue = rows.filter((r) => ticked.has(r.handle))
    if (queue.length === 0) return
    stopRef.current = false
    setResults([])
    setStopped(null)
    setLeft(queue.length)
    setPhase('running')
    window.scrollTo({ top: 0, behavior: 'smooth' })

    let next = 0
    const done: ImportOneResult[] = []
    // The product data is what we read and showed; the server checks it again.
    const strip = (r: Row): ImportedProduct => {
      const { existing: _existing, ...product } = r
      void _existing
      return product
    }
    async function worker() {
      while (!stopRef.current && next < queue.length) {
        const r = queue[next++]
        if (!r) break
        let res: ImportOneResult
        try {
          res = await importShopifyProductAction(listingId, strip(r))
        } catch {
          res = { status: 'failed', name: r.name, message: 'Something went wrong with this one. Try it again.' }
        }
        done.push(res)
        setResults([...done])
        setLeft((n) => n - 1)
        if (res.status === 'failed' && res.stop) {
          stopRef.current = true
          setStopped(res.message)
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, queue.length) }, worker))
    setLeft(0)
    setPhase('done')
  }

  // ---------------------------------------------------------------------------
  // Running and done
  // ---------------------------------------------------------------------------

  if (phase !== 'pick') {
    const total = results.length + left
    const ready = results.filter((r) => r.status === 'created' || r.status === 'updated')
    const failed = results.filter((r) => r.status === 'failed')
    const skipped = results.filter((r) => r.status === 'skipped')
    const notRun = phase === 'done' ? rows.filter((r) => ticked.has(r.handle)).length - results.length : 0
    const pct = total === 0 ? 100 : Math.round((results.length / total) * 100)
    return (
      <section className="space-y-5" data-testid="import-results" data-phase={phase}>
        <div className={`rounded-2xl border border-charcoal/10 bg-white p-6 sm:p-8 ${N_CARD}`}>
          <h2 className={`font-headline text-xl text-brand-black ${N_H2}`}>
            {phase === 'running'
              ? `Bringing In ${results.length + 1 > total ? total : results.length + 1} of ${total}`
              : ready.length === 1
                ? '1 Draft Ready'
                : `${ready.length} Drafts Ready`}
          </h2>
          <p className={`mt-1 font-body text-sm text-charcoal-soft ${N_BODY}`}>
            {phase === 'running'
              ? 'Keep this page open while your products come in. Photos take the longest.'
              : 'Open each draft to set your stock and shipping, then send it for review.'}
          </p>
          <div
            className="mt-5 h-2 overflow-hidden rounded-full bg-charcoal/10 look-new:h-2.5 look-new:border look-new:border-[#85838A] look-new:bg-[#E0DFE6]"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={results.length}
            aria-label="Import Progress"
          >
            <div className="h-full rounded-full bg-amber-gold transition-[width] duration-300 look-new:bg-ink" style={{ width: `${pct}%` }} />
          </div>
          {stopped && (
            <p role="alert" className={`mt-4 flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 font-body text-sm text-amber-900 ${N_PROBLEM}`}>
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                {stopped}
                {notRun > 0 && ` ${notRun === 1 ? '1 product was' : `${notRun} products were`} not brought in.`}
              </span>
            </p>
          )}
          {phase === 'done' && (
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/dashboard/products?tab=drafts" className={GOLD_BUTTON} data-testid="import-go-drafts">
                Go to Drafts
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
              <button type="button" onClick={reset} className={QUIET_BUTTON}>
                <RotateCcw className="size-4" aria-hidden="true" />
                Import More
              </button>
            </div>
          )}
        </div>

        {results.length > 0 && (
          <ul className="divide-y divide-charcoal/10 overflow-hidden rounded-2xl border border-charcoal/10 bg-white look-new:divide-[#E7E6EB] look-new:border-[#E7E6EB]">
            {results.map((r, i) => (
              <li key={`${r.name}-${i}`} className="flex flex-wrap items-center gap-3 px-5 py-4" data-import-status={r.status}>
                <span
                  className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-full look-new:bg-[#ECEBEF] look-new:text-ink',
                    r.status === 'failed' ? 'bg-red-50 text-red-700' : r.status === 'skipped' ? 'bg-charcoal/10 text-charcoal' : 'bg-green-100 text-green-700'
                  )}
                  aria-hidden="true"
                >
                  {r.status === 'failed' ? <AlertTriangle className="size-4" /> : <Check className="size-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-subhead text-sm font-semibold text-brand-black look-new:whitespace-normal look-new:text-base look-new:text-ink look-new:[overflow-wrap:anywhere]">{r.name}</p>
                  <p className={`font-body text-xs text-charcoal-soft ${N_HINT}`}>
                    {r.status === 'created'
                      ? `New Draft · ${r.photos === 0 ? 'No Photos Yet' : r.photos === 1 ? '1 Photo' : `${r.photos} Photos`}`
                      : r.status === 'updated'
                        ? 'Draft Updated'
                        : 'message' in r
                          ? r.message
                          : ''}
                  </p>
                  {(r.status === 'created' || r.status === 'updated') && r.suggested && (
                    <p className={`font-body text-xs text-charcoal-soft ${N_HINT}`} data-testid="import-photos-suggested">
                      Main and Real Photos Suggested. Check Them in the Draft.
                    </p>
                  )}
                  {(r.status === 'created' || r.status === 'updated') &&
                    r.photoNotes.map((n) => (
                      <p key={n} className={`font-body text-xs text-amber-800 ${N_HINT}`}>
                        {n}
                      </p>
                    ))}
                </div>
                {r.status !== 'failed' && (
                  <Link
                    href={`/dashboard/products/${r.productId}/edit`}
                    aria-label={lookNew ? actionName(r.status === 'skipped' ? 'View' : 'Finish Draft', r.name) : undefined}
                    className={`font-subhead text-sm font-semibold text-brand-black underline underline-offset-4 ${N_LINK}`}
                  >
                    {r.status === 'skipped' ? 'View' : 'Finish Draft'}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
        {phase === 'done' && (failed.length > 0 || skipped.length > 0) && (
          <p className={`font-body text-xs text-charcoal-soft ${N_HINT}`}>
            {[
              failed.length > 0 && `${failed.length} could not come in`,
              skipped.length > 0 && `${skipped.length} already in your Shop`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}
      </section>
    )
  }

  // ---------------------------------------------------------------------------
  // Pick a way in
  // ---------------------------------------------------------------------------

  const pageChooser =
    pages.length > 1 ? (
      <label className={`flex flex-wrap items-center gap-3 font-subhead text-sm font-semibold text-brand-black look-new:grid look-new:max-w-[420px] look-new:gap-1.5 ${N_LABEL}`}>
        Import Into
        <select
          value={listingId}
          onChange={(e) => {
            setListingId(e.target.value)
            reset()
          }}
          className={`min-h-[44px] rounded-xl border border-charcoal/15 bg-white px-3 font-body text-sm look-new:w-full look-new:min-w-0 look-new:font-normal ${N_INPUT}`}
          data-testid="import-listing"
        >
          {pages.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
    ) : null

  if (!source) {
    return (
      <div className="space-y-5">
        {pageChooser}
        {page.room !== null && (
          <p className={`font-body text-sm text-charcoal-soft ${N_BODY}`}>
            {page.name} has room for {page.room === 1 ? '1 more product' : `${page.room} more products`} on its plan.
          </p>
        )}
        <div className="grid gap-5 md:grid-cols-2">
          <form
            className={`flex flex-col rounded-2xl border border-charcoal/10 bg-white p-6 sm:p-8 ${N_CARD}`}
            onSubmit={(e) => {
              e.preventDefault()
              if (busy) return
              void readLink(1)
            }}
            data-testid="import-link-card"
          >
            <span className="look-new:hidden flex size-12 items-center justify-center rounded-2xl bg-amber-50 text-brand-black" aria-hidden="true">
              <Link2 className="size-5" />
            </span>
            <h2 className={`mt-5 font-headline text-xl text-brand-black look-new:mt-0 ${N_H2}`}>Paste Your Shopify Link</h2>
            <p className={`mt-1 font-body text-sm text-charcoal-soft ${N_BODY}`}>
              The address of your store. We read the products it shows the public.
            </p>
            <label
              htmlFor="shopify-link"
              className={`sr-only look-new:not-sr-only look-new:mt-5 ${N_LABEL}`}
            >
              Store Address
            </label>
            {lookNew && (
              <p id="shopify-link-hint" className="mt-1 font-subhead text-sm text-charcoal">
                Like yourstore.com.
              </p>
            )}
            <input
              id="shopify-link"
              type="text"
              inputMode="url"
              autoComplete="url"
              placeholder={lookNew ? undefined : 'yourstore.com'}
              aria-describedby={lookNew ? 'shopify-link-hint' : undefined}
              value={link}
              onChange={(e) => setLink(e.target.value)}
              className={`mt-5 min-h-[48px] w-full rounded-xl border border-charcoal/15 bg-off-white px-4 font-body text-base text-brand-black placeholder:text-charcoal-faint focus:border-amber-gold focus:outline-none look-new:mt-1.5 ${N_INPUT}`}
              data-testid="import-link"
            />
            <button type="submit" disabled={busy !== null || link.trim().length === 0} className={cn(GOLD_BUTTON, 'mt-4 w-full look-new:w-auto look-new:self-start')}>
              {busy === 'link' ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              {busy === 'link' ? 'Reading Your Store' : 'Read My Store'}
            </button>
          </form>

          <div className={`flex flex-col rounded-2xl border border-charcoal/10 bg-white p-6 sm:p-8 ${N_CARD}`} data-testid="import-csv-card">
            <span className="look-new:hidden flex size-12 items-center justify-center rounded-2xl bg-pale-lavender text-brand-black" aria-hidden="true">
              <FileSpreadsheet className="size-5" />
            </span>
            <h2 className={`mt-5 font-headline text-xl text-brand-black look-new:mt-0 ${N_H2}`}>Upload Your Shopify CSV</h2>
            <p className={`mt-1 font-body text-sm text-charcoal-soft ${N_BODY}`}>
              In Shopify, go to Products, then Export, and choose CSV for Excel or Numbers.
            </p>
            <label
              className={cn(
                'mt-5 flex min-h-[112px] flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-charcoal/15 bg-off-white px-4 text-center transition-colors hover:border-amber-gold look-new:border-[#85838A] look-new:bg-white look-new:hover:border-ink look-new:has-focus-visible:outline-solid look-new:has-focus-visible:outline-2 look-new:has-focus-visible:outline-offset-2 look-new:has-focus-visible:outline-ground',
                busy !== null && 'pointer-events-none opacity-60'
              )}
            >
              {busy === 'csv' ? (
                <Loader2 className="size-5 animate-spin text-charcoal" aria-hidden="true" />
              ) : (
                <span className="font-subhead text-sm font-semibold text-brand-black look-new:text-base look-new:text-ink">
                  Choose Your CSV File
                </span>
              )}
              <span className={`font-body text-xs text-charcoal-soft ${N_HINT}`}>Up to 5 MB</span>
              <input
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                data-testid="import-csv"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f) void readCsv(f)
                }}
              />
            </label>
          </div>
        </div>
        {error && (
          <p role="alert" className={`flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 font-body text-sm text-red-800 ${N_PROBLEM}`} data-testid="import-error">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        )}
      </div>
    )
  }

  // ---------------------------------------------------------------------------
  // Checklist
  // ---------------------------------------------------------------------------

  const tickedCount = ticked.size
  const fullSet = defaultTicks(rows, ticked)
  const canTickMore = fullSet.size > ticked.size

  return (
    <div className="space-y-5" data-testid="import-checklist">
      <div className={`flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-charcoal/10 bg-white p-5 sm:p-6 ${N_CARD}`}>
        <div>
          <p className="font-subhead text-xs font-semibold uppercase tracking-wide text-charcoal-soft look-new:text-sm look-new:normal-case look-new:tracking-normal look-new:text-charcoal look-new:[overflow-wrap:anywhere]">
            {source.kind === 'link' ? source.link.replace(/^https?:\/\//, '').replace(/\/$/, '') : source.fileName}
          </p>
          <h2 className={`mt-1 font-headline text-xl text-brand-black ${N_H2}`} data-testid="import-count">
            {countLine(rows)}
          </h2>
          {(filledLine(rows) || sorting) && (
            <p className={`mt-0.5 flex items-center gap-1.5 font-body text-xs text-charcoal-soft ${N_HINT}`} data-testid="import-filled" aria-live="polite">
              {sorting && <Loader2 className="size-3 animate-spin" aria-hidden="true" />}
              {sorting ? 'Picking Departments for the Rest' : filledLine(rows)}
            </p>
          )}
          {page.room !== null && (
            <p className={`mt-0.5 font-body text-xs text-charcoal-soft ${N_HINT}`}>
              Room for {Math.max(0, roomLeft) === 1 ? '1 more new product' : `${Math.max(0, roomLeft)} more new products`} on {page.name}.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={QUIET_BUTTON}
            onClick={() => setTicked(canTickMore ? fullSet : new Set())}
            disabled={tickable.length === 0}
            data-testid="import-select"
          >
            {canTickMore ? `Select ${fullSet.size}` : lookNew ? 'Clear' : 'Clear Ticks'}
          </button>
          <button type="button" className={QUIET_BUTTON} onClick={reset}>
            Start Over
          </button>
        </div>
      </div>

      {source.kind === 'link' && !source.matchesPage && (
        <p className={`flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 font-body text-sm text-amber-900 ${N_NOTE}`} data-testid="import-mismatch">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          This store isn&apos;t the website on your page. You can still bring products in, and we&apos;ll take a look at each one
          when you send it for review.
        </p>
      )}
      {error && (
        <p role="alert" className={`rounded-xl bg-red-50 px-4 py-3 font-body text-sm text-red-800 ${N_PROBLEM}`}>
          {error}
        </p>
      )}

      <ul className="divide-y divide-charcoal/10 overflow-hidden rounded-2xl border border-charcoal/10 bg-white look-new:divide-[#E7E6EB] look-new:border-[#E7E6EB]">
        {rows.map((r) => {
          const on = ticked.has(r.handle)
          const disabled = !canTick(r)
          const id = `import-${r.handle}`
          const img = r.images[0]
          return (
            <li key={r.handle} className={cn('transition-colors', on && 'bg-amber-50/50 look-new:bg-[#F4F4F7]')} data-import-row={r.handle}>
              <label htmlFor={id} className={cn('flex items-center gap-4 px-4 py-3 sm:px-5', disabled ? 'cursor-not-allowed' : 'cursor-pointer')}>
                <input
                  id={id}
                  type="checkbox"
                  checked={on}
                  disabled={disabled}
                  onChange={() => toggle(r)}
                  className="size-5 shrink-0 rounded accent-amber-gold look-new:accent-ink"
                />
                <span className={cn('size-16 shrink-0 overflow-hidden rounded-xl bg-charcoal/5 look-new:rounded-lg', !img && 'look-new:hidden')}>
                  {img ? (
                    // Remote photos from the owner's own store, shown before anything is saved.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={thumb(img.src)}
                      alt=""
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className={cn('size-full object-cover', disabled && 'opacity-50')}
                    />
                  ) : (
                    <span className="flex size-full items-center justify-center text-charcoal/25">
                      <Package className="size-6" aria-hidden="true" />
                    </span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn('block truncate font-subhead text-sm font-semibold look-new:whitespace-normal look-new:text-base look-new:[overflow-wrap:anywhere]', disabled ? 'text-charcoal-soft' : 'text-brand-black')}>
                    {r.name}
                  </span>
                  <span className={`block font-body text-xs text-charcoal-soft ${N_HINT}`}>
                    {[
                      priceLabel(r),
                      r.variants.length > 1 ? `${r.variants.length} Variants` : null,
                      r.kind === 'digital' ? 'Digital Download' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  {r.existing !== 'in_shop' && (
                    <span className={`block truncate font-body text-xs text-charcoal-soft look-new:whitespace-normal ${N_HINT}`} data-import-department={departmentFor(r)?.productType ?? ''}>
                      {departmentLine(r) ?? 'Pick a Department in the Draft'}
                    </span>
                  )}
                  <span className="mt-1.5 flex flex-wrap gap-1.5">
                    {r.existing === 'in_shop' && <Pill tone="grey">Already in Your Shop</Pill>}
                    {r.existing === 'draft' && <Pill tone="lavender">Draft in Your Shop</Pill>}
                    {r.hiddenInStore && <Pill tone="grey">Hidden in Shopify</Pill>}
                    {r.existing !== 'in_shop' &&
                      r.look.map((l) => (
                      <Pill key={l} tone="amber">
                        {LOOK_LABELS[l]}
                      </Pill>
                    ))}
                  </span>
                </span>
              </label>
            </li>
          )
        })}
      </ul>

      {source.kind === 'link' && source.more && (
        <button
          type="button"
          className={cn(QUIET_BUTTON, 'w-full')}
          disabled={busy !== null}
          onClick={() => void readLink(source.page + 1)}
          data-testid="import-more"
        >
          {busy === 'more' ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
          Read the Next 250
        </button>
      )}

      {/* Sits above the Report a Problem pill, which is fixed at bottom-4. */}
      <div className="sticky bottom-20 z-30">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-charcoal/10 bg-white/95 p-3 shadow-lg backdrop-blur sm:p-4 look-new:border-[#85838A] look-new:bg-white">
          <p className="hidden font-body text-sm text-charcoal sm:block look-new:text-base">
            {tickedCount === 0 ? lookNew ? 'Choose the products to bring in.' : 'Tick the products to bring in.' : 'They come in as drafts. Nothing goes live yet.'}
          </p>
          <button
            type="button"
            className={cn(GOLD_BUTTON, 'w-full sm:w-auto')}
            disabled={tickedCount === 0}
            onClick={() => void runImport()}
            data-testid="import-run"
          >
            {tickedCount === 1 ? 'Import 1 Product' : `Import ${tickedCount} Products`}
          </button>
        </div>
      </div>
    </div>
  )
}

function Pill({ tone, children }: { tone: 'grey' | 'lavender' | 'amber'; children: React.ReactNode }) {
  const lookNew = useLookNew()
  // A fact about the row, not a status (rule 36).
  if (lookNew) return <Tag>{children}</Tag>
  return (
    <span
      className={cn(
        'rounded-full px-2 py-0.5 font-subhead text-[11px] font-semibold',
        tone === 'grey' && 'bg-charcoal/10 text-charcoal',
        tone === 'lavender' && 'bg-pale-lavender text-charcoal',
        tone === 'amber' && 'bg-amber-100 text-amber-800'
      )}
    >
      {children}
    </span>
  )
}
