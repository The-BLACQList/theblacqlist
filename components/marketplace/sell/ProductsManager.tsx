'use client'

// Shop round 2, 2b: the products list body. Rows with a photo, price and
// stock; Quick Edit for one-size products; Duplicate, Archive and Restore;
// and a bulk bar once products are ticked. The page works out every row on
// the server; this only holds what is ticked and what is open.

import { useState, useTransition, type ReactNode } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Copy, MoreHorizontal, Package, Pencil } from 'lucide-react'

import { actionName } from '@/components/account/refresh/look'
import { StatusPill } from '@/components/signed-in/kit/StatusPill'
import { STAGE_KIND } from '@/components/signed-in/shop/ProductPageHeader'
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
  'items-center gap-1.5 font-subhead transition-colors'
const MENU_ITEM =
  'min-h-11 px-4 text-base hover:bg-[#ECEBEF] flex w-full items-center gap-2 text-left font-subhead font-semibold text-brand-black disabled:opacity-50'

/** The four kinds of status pill (rule 9), by what the seller sees. */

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
  /** Repeated buttons say which product they act on (rule 19). */
  const named = (action: string, row: ManagedRow) => (actionName(action, row.name))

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
    <div className="space-y-4" data-testid="products-manager">
      {notice && (
        <p
          role={notice.kind === 'error' ? 'alert' : 'status'}
          className={`font-body ${
            notice.kind === 'error'
              ? `${N_PROBLEM}`
              : `${N_NOTE}`
          }`}
          data-testid="products-notice"
        >
          {notice.text}
        </p>
      )}

      {editorOpen && rows.length > 0 && (
        <label className="inline-flex items-center font-subhead font-semibold min-h-11 gap-3 px-0 text-base text-ink">
          <input
            type="checkbox"
            className="size-5 accent-ink"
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

      <ul className="rounded-2xl border bg-white divide-y divide-[#E7E6EB] border-[#E7E6EB]">
        {rows.map((row) => (
          <li key={row.id} className="px-4 py-4 md:px-6" data-testid="product-row" data-product-id={row.id}>
            <div className="flex flex-wrap items-start gap-x-3 gap-y-1 sm:flex-nowrap">
              {editorOpen && (
                <TickBox>
                  <input
                    type="checkbox"
                    aria-label={`Select ${row.name}`}
                    className="shrink-0 mt-0 size-5 accent-ink"
                    checked={selected.has(row.id)}
                    onChange={() => toggle(row.id)}
                  />
                </TickBox>
              )}
              {/* The product's own photo, or nothing (rule 24). */}
              <div className={`relative size-14 ${row.thumb ? '' : 'hidden'} shrink-0 overflow-hidden rounded-lg bg-off-white`}>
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
                      className="font-subhead font-semibold hover:underline min-w-0 py-2.5 text-base text-ink [overflow-wrap:anywhere]"
                    >
                      {row.name}
                    </Link>
                  ) : (
                    <span className="font-subhead font-semibold text-base text-ink [overflow-wrap:anywhere]">
                      {row.name}
                    </span>
                  )}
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
                </div>
                <p className="mt-1 font-body text-sm text-charcoal">
                  <span className="font-semibold text-ink" data-testid="product-price">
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
                    className="mt-3 flex flex-wrap items-end rounded-xl gap-4 bg-[#F4F4F7] p-4"
                    onSubmit={(e) => {
                      e.preventDefault()
                      saveQuick(row.id)
                    }}
                    data-testid="quick-edit"
                  >
                    <label className={`flex flex-col font-subhead gap-1.5 ${N_LABEL}`}>
                      Price
                      <span className="flex items-center border bg-white rounded-xl border-[#85838A] px-3 focus-within:outline-solid focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ground">
                        <span aria-hidden="true" className="font-normal text-charcoal">
                          $
                        </span>
                        <input
                          name="price"
                          inputMode="decimal"
                          className="w-24 bg-transparent px-1 font-body text-brand-black outline-none h-[46px] text-base font-normal"
                          value={quick.price}
                          onChange={(e) => setQuick((q) => ({ ...q, price: e.target.value }))}
                          autoFocus
                        />
                      </span>
                    </label>
                    {quick.quantity === null ? (
                      <p className="font-body pb-3 text-base text-charcoal">
                        Stock: Unlimited
                      </p>
                    ) : (
                      <label className={`flex flex-col font-subhead gap-1.5 ${N_LABEL}`}>
                        In Stock
                        <input
                          name="quantity"
                          inputMode="numeric"
                          className={`h-10 w-24 border font-body font-normal ${N_INPUT}`}
                          value={quick.quantity}
                          onChange={(e) => setQuick((q) => ({ ...q, quantity: e.target.value }))}
                        />
                      </label>
                    )}
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={pending}
                        className={`inline-flex items-center font-subhead disabled:opacity-60 ${N_PRIMARY}`}
                      >
                        {pending ? 'Saving…' : 'Save'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickId(null)}
                        className={`inline-flex items-center font-subhead ${N_SECONDARY}`}
                      >
                        Cancel
                      </button>
                    </div>
                    {quickError && (
                      <p role="alert" className={`w-full ${N_ERROR}`}>
                        {quickError}
                      </p>
                    )}
                  </form>
                )}
              </div>

              <div className="flex w-full shrink-0 items-center justify-end sm:w-auto gap-2">
                {editorOpen && row.quick && !row.archived && quickId !== row.id && (
                  <button
                    type="button"
                    onClick={() => openQuick(row)}
                    aria-label={named('Quick Edit', row)}
                    className={`${SMALL_BUTTON} hidden sm:inline-flex ${N_SECONDARY}`}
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
                    className={`${SMALL_BUTTON} inline-flex ${N_SECONDARY}`}
                  >
                    Edit
                  </Link>
                )}
                {(editorOpen || row.viewHref) && (
                  <details className="relative">
                    <summary
                      className="flex cursor-pointer list-none items-center justify-center size-11 rounded-full border border-[#85838A] text-ink hover:border-ink hover:bg-white [&::-webkit-details-marker]:hidden"
                      aria-label={`More for ${row.name}`}
                      data-testid="product-more"
                    >
                      <MoreHorizontal className="size-4" aria-hidden="true" />
                    </summary>
                    <div className="absolute right-0 z-40 mt-1 overflow-hidden rounded-xl border bg-white py-1 shadow-lg w-56 border-[#85838A]">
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
          className="sticky bottom-4 z-30 flex flex-wrap items-center rounded-2xl px-4 py-3 shadow-xl gap-3 border border-[#85838A] bg-white text-ink"
          data-testid="products-bulk-bar"
        >
          <span className="mr-1 font-subhead font-semibold text-base">{ticked.length} Selected</span>
          {anyLive && (
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => bulkProductsAction(ticked, { op: 'archive' }), () => setSelected(new Set()))}
              className={`inline-flex items-center font-subhead disabled:opacity-60 ${N_SECONDARY}`}
            >
              Archive
            </button>
          )}
          {anyArchived && (
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => bulkProductsAction(ticked, { op: 'restore' }), () => setSelected(new Set()))}
              className={`inline-flex items-center font-subhead disabled:opacity-60 ${N_SECONDARY}`}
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
            <label className={`sr-only not-sr-only whitespace-nowrap ${N_LABEL}`} htmlFor="bulk-stock">
              Set Stock To
            </label>
            <input
              id="bulk-stock"
              inputMode="numeric"
              value={bulkStock}
              onChange={(e) => setBulkStock(e.target.value)}
              className={`w-20 font-body h-auto border ${N_INPUT}`}
              data-testid="bulk-stock"
            />
            <button
              type="submit"
              disabled={pending || bulkStock.trim() === ''}
              className={`inline-flex items-center font-subhead disabled:opacity-60 whitespace-nowrap ${N_SECONDARY}`}
            >
              Set Stock
            </button>
          </form>
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            className={`ml-auto px-2 font-subhead ${N_LINK}`}
          >
            Clear
          </button>
        </div>
      )}
    </div>
  )
}

/** Ticket 430: a 44px target around the tick box. */
function TickBox({ children }: { children: ReactNode }) {
  return <label className="-ml-3 flex size-11 shrink-0 cursor-pointer items-center justify-center">{children}</label>
}
