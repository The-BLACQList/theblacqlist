'use client'

// Shop round 2, 2b: the products list body. Rows with a photo, price and
// stock; Quick Edit for one-size products; Duplicate, Archive and Restore;
// and a bulk bar once products are ticked. The page works out every row on
// the server; this only holds what is ticked and what is open.

import { useState, useTransition, type ReactNode } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Copy, EyeOff, MoreHorizontal, Package, Pencil } from 'lucide-react'

import { actionName } from '@/components/account/refresh/look'
import { useLookNew } from '@/components/signed-in/LookNew'
import { StatusPill, type StatusKind } from '@/components/signed-in/kit/StatusPill'
import { Tag } from '@/components/signed-in/kit/Tag'
import {
  N_ERROR,
  N_INPUT,
  N_LABEL,
  N_LINK,
  N_NOTE,
  N_PRIMARY,
  N_PROBLEM,
  N_SECONDARY,
} from '@/components/signed-in/shop/look'
import {
  bulkProductsAction,
  duplicateProductAction,
  quickEditProductAction,
} from '@/lib/actions/marketplace/productList'

export interface ManagedRow {
  id: string
  name: string
  stage: string
  stageLabel: string
  stageClass: string
  /** On a page below Growth, so the public can't see it. */
  hiddenOnPage: boolean
  thumb: string | null
  priceLabel: string
  stockLabel: string
  /** Sold Out or Low Stock, for products that are selling or in review. */
  stockFlag: 'sold_out' | 'low' | null
  updatedLabel: string
  listingName: string | null
  editHref: string
  viewHref: string | null
  archived: boolean
  /** Set when the product has one size: Quick Edit's starting values. */
  quick: { price: string; quantity: string | null } | null
}

type Notice = { kind: 'ok' | 'error'; text: string } | null

const SMALL_BUTTON =
  'min-h-[36px] items-center gap-1.5 rounded-lg px-3 font-subhead text-xs font-semibold text-brand-black transition-colors'
const MENU_ITEM =
  'look-new:min-h-11 look-new:px-4 look-new:text-base look-new:hover:bg-[#ECEBEF] flex w-full min-h-[40px] items-center gap-2 px-3 text-left font-subhead text-xs font-semibold text-brand-black hover:bg-off-white disabled:opacity-50'

/** The four kinds of status pill (rule 9), by what the seller sees. */
const STAGE_KIND: Record<string, StatusKind> = {
  live: 'done',
  in_review: 'waiting',
  not_approved: 'no',
  hidden: 'no',
}

function supabaseHosted(src: string): boolean {
  return /^https:\/\/[^/]+\.supabase\.co\/storage\/v1\/object\/public\//.test(src)
}

export function ProductsManager({ rows, editorOpen }: { rows: ManagedRow[]; editorOpen: boolean }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [quickId, setQuickId] = useState<string | null>(null)
  const [quick, setQuick] = useState<{ price: string; quantity: string | null }>({ price: '', quantity: null })
  const [quickError, setQuickError] = useState<string | null>(null)
  const [bulkStock, setBulkStock] = useState('')
  const [notice, setNotice] = useState<Notice>(null)

  const lookNew = useLookNew()
  /** Repeated buttons say which product they act on (rule 19). */
  const named = (action: string, row: ManagedRow) => (lookNew ? actionName(action, row.name) : undefined)

  const pageIds = rows.map((r) => r.id)
  const ticked = pageIds.filter((id) => selected.has(id))
  const allTicked = ticked.length > 0 && ticked.length === pageIds.length
  const tickedRows = rows.filter((r) => selected.has(r.id))
  const anyArchived = tickedRows.some((r) => r.archived)
  const anyLive = tickedRows.some((r) => !r.archived)

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function run(work: () => Promise<{ success: true; message: string; productId?: string } | { error: string }>, after?: (productId?: string) => void) {
    setNotice(null)
    startTransition(async () => {
      const result = await work()
      if ('error' in result) {
        setNotice({ kind: 'error', text: result.error })
        return
      }
      setNotice({ kind: 'ok', text: result.message })
      after?.(result.productId)
      router.refresh()
    })
  }

  function openQuick(row: ManagedRow) {
    if (!row.quick) return
    setQuickId(row.id)
    setQuick(row.quick)
    setQuickError(null)
  }

  function saveQuick(id: string) {
    setQuickError(null)
    startTransition(async () => {
      const result = await quickEditProductAction(id, quick)
      if ('error' in result) {
        setQuickError(result.error)
        return
      }
      setQuickId(null)
      setNotice({ kind: 'ok', text: result.message })
      router.refresh()
    })
  }

  return (
    <div className="space-y-3 look-new:space-y-4" data-testid="products-manager">
      {notice && (
        <p
          role={notice.kind === 'error' ? 'alert' : 'status'}
          className={`rounded-lg px-4 py-3 font-body text-sm ${
            notice.kind === 'error'
              ? `bg-red-50 text-red-800 ${N_PROBLEM}`
              : `bg-pale-lavender/60 text-brand-black ${N_NOTE}`
          }`}
          data-testid="products-notice"
        >
          {notice.text}
        </p>
      )}

      {editorOpen && rows.length > 0 && (
        <label className="inline-flex min-h-[36px] items-center gap-2 px-1 font-subhead text-xs font-semibold text-charcoal look-new:min-h-11 look-new:gap-3 look-new:px-0 look-new:text-base look-new:text-ink">
          <input
            type="checkbox"
            className="size-4 accent-amber-gold look-new:size-5 look-new:accent-ink"
            checked={allTicked}
            onChange={() =>
              setSelected((prev) => {
                const next = new Set(prev)
                for (const id of pageIds) {
                  if (allTicked) next.delete(id)
                  else next.add(id)
                }
                return next
              })
            }
            data-testid="products-select-page"
          />
          Select Products on This Page
        </label>
      )}

      <ul className="divide-y divide-charcoal/5 rounded-2xl border border-charcoal/10 bg-white look-new:divide-[#E7E6EB] look-new:border-[#E7E6EB]">
        {rows.map((row) => (
          <li key={row.id} className="px-3 py-3 sm:px-4 look-new:px-4 look-new:py-4 look-new:md:px-6" data-testid="product-row" data-product-id={row.id}>
            <div className="flex flex-wrap items-start gap-x-3 gap-y-1 sm:flex-nowrap">
              {editorOpen && (
                <TickBox wrap={lookNew}>
                  <input
                    type="checkbox"
                    aria-label={`Select ${row.name}`}
                    className="mt-5 size-4 shrink-0 accent-amber-gold look-new:mt-0 look-new:size-5 look-new:accent-ink"
                    checked={selected.has(row.id)}
                    onChange={() => toggle(row.id)}
                  />
                </TickBox>
              )}
              {/* The product's own photo, or nothing (rule 24). */}
              <div className={`relative size-14 ${row.thumb ? '' : 'look-new:hidden'} shrink-0 overflow-hidden rounded-lg bg-off-white`}>
                {row.thumb ? (
                  <Image
                    src={row.thumb}
                    alt=""
                    fill
                    sizes="56px"
                    className="object-cover"
                    unoptimized={!supabaseHosted(row.thumb)}
                  />
                ) : (
                  <Package className="absolute inset-0 m-auto size-6 text-charcoal/25" aria-hidden="true" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {editorOpen ? (
                    <Link
                      href={row.editHref}
                      className="font-subhead text-sm font-semibold text-brand-black hover:underline look-new:min-w-0 look-new:py-2.5 look-new:text-base look-new:text-ink look-new:[overflow-wrap:anywhere]"
                    >
                      {row.name}
                    </Link>
                  ) : (
                    <span className="font-subhead text-sm font-semibold text-brand-black look-new:text-base look-new:text-ink look-new:[overflow-wrap:anywhere]">
                      {row.name}
                    </span>
                  )}
                  {lookNew ? (
                    <>
                      <span data-product-stage={row.stage}>
                        <StatusPill status={row.stage} label={row.stageLabel} kind={STAGE_KIND[row.stage] ?? 'plain'} />
                      </span>
                      {row.stockFlag && (
                        <span data-stock-flag={row.stockFlag}>
                          <Tag>{row.stockFlag === 'sold_out' ? 'Sold Out' : 'Low Stock'}</Tag>
                        </span>
                      )}
                      {row.hiddenOnPage && <Tag>Hidden on Your Page</Tag>}
                    </>
                  ) : (
                    <>
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 font-subhead text-[11px] font-semibold ${row.stageClass}`}
                        data-product-stage={row.stage}
                      >
                        {row.stageLabel}
                      </span>
                      {row.stockFlag && (
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 font-subhead text-[11px] font-semibold ${
                            row.stockFlag === 'sold_out' ? 'bg-red-50 text-red-700' : 'bg-amber-100 text-amber-800'
                          }`}
                          data-stock-flag={row.stockFlag}
                        >
                          {row.stockFlag === 'sold_out' ? 'Sold Out' : 'Low Stock'}
                        </span>
                      )}
                      {row.hiddenOnPage && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-pale-lavender px-2 py-0.5 font-subhead text-[11px] font-semibold text-charcoal">
                          <EyeOff className="size-3" aria-hidden="true" />
                          Hidden on Your Page
                        </span>
                      )}
                    </>
                  )}
                </div>
                <p className="mt-1 font-body text-xs text-charcoal-soft look-new:text-sm look-new:text-charcoal">
                  <span className="font-semibold text-brand-black look-new:text-ink" data-testid="product-price">
                    {row.priceLabel}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span data-testid="product-stock">{row.stockLabel}</span>
                  {row.listingName && (
                    <>
                      <span aria-hidden="true"> · </span>
                      {row.listingName}
                    </>
                  )}
                  <span className="hidden sm:inline">
                    <span aria-hidden="true"> · </span>Updated {row.updatedLabel}
                  </span>
                </p>

                {quickId === row.id && row.quick && (
                  <form
                    className="mt-3 flex flex-wrap items-end gap-3 rounded-xl bg-off-white p-3 look-new:gap-4 look-new:bg-[#F4F4F7] look-new:p-4"
                    onSubmit={(e) => {
                      e.preventDefault()
                      saveQuick(row.id)
                    }}
                    data-testid="quick-edit"
                  >
                    <label className={`flex flex-col gap-1 font-subhead text-xs font-semibold text-charcoal look-new:gap-1.5 ${N_LABEL}`}>
                      Price
                      <span className="flex items-center rounded-lg border border-charcoal/15 bg-white px-2 look-new:rounded-xl look-new:border-[#85838A] look-new:px-3 look-new:focus-within:outline-solid look-new:focus-within:outline-2 look-new:focus-within:outline-offset-2 look-new:focus-within:outline-ground">
                        <span aria-hidden="true" className="text-charcoal-soft look-new:font-normal look-new:text-charcoal">
                          $
                        </span>
                        <input
                          name="price"
                          inputMode="decimal"
                          className="h-10 w-24 bg-transparent px-1 font-body text-sm text-brand-black outline-none look-new:h-[46px] look-new:text-base look-new:font-normal"
                          value={quick.price}
                          onChange={(e) => setQuick((q) => ({ ...q, price: e.target.value }))}
                          autoFocus
                        />
                      </span>
                    </label>
                    {quick.quantity === null ? (
                      <p className="pb-2 font-body text-xs text-charcoal-soft look-new:pb-3 look-new:text-base look-new:text-charcoal">
                        Stock: Unlimited
                      </p>
                    ) : (
                      <label className={`flex flex-col gap-1 font-subhead text-xs font-semibold text-charcoal look-new:gap-1.5 ${N_LABEL}`}>
                        In Stock
                        <input
                          name="quantity"
                          inputMode="numeric"
                          className={`h-10 w-24 rounded-lg border border-charcoal/15 bg-white px-2 font-body text-sm text-brand-black look-new:font-normal ${N_INPUT}`}
                          value={quick.quantity}
                          onChange={(e) => setQuick((q) => ({ ...q, quantity: e.target.value }))}
                        />
                      </label>
                    )}
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={pending}
                        className={`inline-flex min-h-[40px] items-center rounded-full bg-amber-gold px-4 font-subhead text-xs font-bold text-brand-black hover:bg-light-gold disabled:opacity-60 ${N_PRIMARY}`}
                      >
                        {pending ? 'Saving…' : 'Save'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickId(null)}
                        className={`inline-flex min-h-[40px] items-center rounded-full border border-charcoal/15 bg-white px-4 font-subhead text-xs font-semibold text-brand-black ${N_SECONDARY}`}
                      >
                        Cancel
                      </button>
                    </div>
                    {quickError && (
                      <p role="alert" className={`w-full font-body text-xs text-red-700 ${N_ERROR}`}>
                        {quickError}
                      </p>
                    )}
                  </form>
                )}
              </div>

              <div className="flex w-full shrink-0 items-center justify-end gap-1 sm:w-auto look-new:gap-2">
                {editorOpen && row.quick && !row.archived && quickId !== row.id && (
                  <button
                    type="button"
                    onClick={() => openQuick(row)}
                    aria-label={named('Quick Edit', row)}
                    className={`${SMALL_BUTTON} hidden bg-charcoal/5 hover:bg-charcoal/10 sm:inline-flex look-new:sm:inline-flex ${N_SECONDARY}`}
                    data-testid="quick-edit-open"
                  >
                    <Pencil className="size-3.5" aria-hidden="true" />
                    Quick Edit
                  </button>
                )}
                {editorOpen && (
                  <Link
                    href={row.editHref}
                    aria-label={named('Edit', row)}
                    className={`${SMALL_BUTTON} inline-flex bg-charcoal/10 hover:bg-charcoal/20 ${N_SECONDARY}`}
                  >
                    Edit
                  </Link>
                )}
                {(editorOpen || row.viewHref) && (
                  <details className="relative">
                    <summary
                      className="flex size-9 cursor-pointer list-none items-center justify-center rounded-lg text-charcoal hover:bg-charcoal/5 look-new:size-11 look-new:rounded-full look-new:border look-new:border-[#85838A] look-new:text-ink look-new:hover:border-ink look-new:hover:bg-white [&::-webkit-details-marker]:hidden"
                      aria-label={`More for ${row.name}`}
                      data-testid="product-more"
                    >
                      <MoreHorizontal className="size-4" aria-hidden="true" />
                    </summary>
                    <div className="absolute right-0 z-40 mt-1 w-44 overflow-hidden rounded-xl border border-charcoal/10 bg-white py-1 shadow-lg look-new:w-56 look-new:border-[#85838A]">
                      {editorOpen && row.quick && !row.archived && (
                        <button
                          type="button"
                          className={`${MENU_ITEM} sm:hidden`}
                          onClick={(e) => {
                            e.currentTarget.closest('details')?.removeAttribute('open')
                            openQuick(row)
                          }}
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                          Quick Edit
                        </button>
                      )}
                      {editorOpen && (
                        <button
                          type="button"
                          className={MENU_ITEM}
                          disabled={pending}
                          data-testid="product-duplicate"
                          onClick={(e) => {
                            e.currentTarget.closest('details')?.removeAttribute('open')
                            run(
                              () => duplicateProductAction(row.id),
                              (id) => id && router.push(`/dashboard/products/${id}/edit?copied=1`)
                            )
                          }}
                        >
                          <Copy className="size-3.5" aria-hidden="true" />
                          Duplicate
                        </button>
                      )}
                      {editorOpen && (
                        <button
                          type="button"
                          className={MENU_ITEM}
                          disabled={pending}
                          data-testid={row.archived ? 'product-restore' : 'product-archive'}
                          onClick={(e) => {
                            e.currentTarget.closest('details')?.removeAttribute('open')
                            run(() => bulkProductsAction([row.id], { op: row.archived ? 'restore' : 'archive' }))
                          }}
                        >
                          {row.archived ? 'Restore' : 'Archive'}
                        </button>
                      )}
                      {row.viewHref && (
                        <Link href={row.viewHref} target="_blank" rel="noopener noreferrer" className={MENU_ITEM}>
                          View in the Shop
                        </Link>
                      )}
                    </div>
                  </details>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>

      {editorOpen && ticked.length > 0 && (
        <div
          className="sticky bottom-4 z-30 flex flex-wrap items-center gap-2 rounded-2xl bg-brand-black px-4 py-3 text-white shadow-xl look-new:gap-3 look-new:border look-new:border-[#85838A] look-new:bg-white look-new:text-ink"
          data-testid="products-bulk-bar"
        >
          <span className="mr-1 font-subhead text-sm font-semibold look-new:text-base">{ticked.length} Selected</span>
          {anyLive && (
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => bulkProductsAction(ticked, { op: 'archive' }), () => setSelected(new Set()))}
              className={`inline-flex min-h-[36px] items-center rounded-full bg-white/10 px-4 font-subhead text-xs font-semibold hover:bg-white/20 disabled:opacity-60 ${N_SECONDARY}`}
            >
              Archive
            </button>
          )}
          {anyArchived && (
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => bulkProductsAction(ticked, { op: 'restore' }), () => setSelected(new Set()))}
              className={`inline-flex min-h-[36px] items-center rounded-full bg-white/10 px-4 font-subhead text-xs font-semibold hover:bg-white/20 disabled:opacity-60 ${N_SECONDARY}`}
            >
              Restore
            </button>
          )}
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              run(() => bulkProductsAction(ticked, { op: 'stock', quantity: bulkStock }), () => setBulkStock(''))
            }}
          >
            <label className={`sr-only look-new:not-sr-only look-new:whitespace-nowrap ${N_LABEL}`} htmlFor="bulk-stock">
              Set Stock To
            </label>
            <input
              id="bulk-stock"
              inputMode="numeric"
              placeholder={lookNew ? undefined : 'Stock'}
              value={bulkStock}
              onChange={(e) => setBulkStock(e.target.value)}
              className={`h-9 w-20 rounded-full bg-white px-3 font-body text-sm text-brand-black look-new:h-auto look-new:border ${N_INPUT}`}
              data-testid="bulk-stock"
            />
            <button
              type="submit"
              disabled={pending || bulkStock.trim() === ''}
              className={`inline-flex min-h-[36px] items-center rounded-full bg-amber-gold px-4 font-subhead text-xs font-bold text-brand-black hover:bg-light-gold disabled:opacity-60 look-new:whitespace-nowrap ${N_SECONDARY}`}
            >
              Set Stock
            </button>
          </form>
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            className={`ml-auto inline-flex min-h-[36px] items-center px-2 font-subhead text-xs font-semibold text-white/80 hover:text-white ${N_LINK}`}
          >
            Clear
          </button>
        </div>
      )}
    </div>
  )
}

/** Ticket 430: a 44px target around the tick box; today it stands alone. */
function TickBox({ wrap, children }: { wrap: boolean; children: ReactNode }) {
  if (!wrap) return children
  return <label className="-ml-3 flex size-11 shrink-0 cursor-pointer items-center justify-center">{children}</label>
}
