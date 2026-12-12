'use client'

// Ticket 213: Where to Buy, for the product's owner. The stores they've added,
// each with its review state and how fresh it is, Still There and Remove, and
// a form to add another. New stores wait for the founder before they show.

import { useActionState, useState } from 'react'
import { Loader2, Plus } from 'lucide-react'

import { addStockistAction, ownerStockistAction, type StockistState } from '@/lib/actions/marketplace/stockists'

import { StoreFields } from './StoreFields'

export type PanelRow = {
  id: string
  status: 'pending' | 'approved' | 'declined'
  storeLine: string
  statusLabel: string
  /** "Updated Dec 11, 2026" on an approved row. */
  dateLine: string | null
  /** Amber note: stale or reported. */
  warning: string | null
}

type Props = {
  productKind: 'marketplace' | 'directory'
  productId: string
  returnPath: string
  rows: PanelRow[]
  /** Heading level and wording differ slightly between the two pages. */
  compact?: boolean
}

function Hidden({ productKind, productId, returnPath }: Pick<Props, 'productKind' | 'productId' | 'returnPath'>) {
  return (
    <>
      <input type="hidden" name="product_kind" value={productKind} />
      <input type="hidden" name="product_id" value={productId} />
      <input type="hidden" name="return_path" value={returnPath} />
    </>
  )
}

function RowActions({ row, returnPath }: { row: PanelRow; returnPath: string }) {
  const [state, action, pending] = useActionState<StockistState, FormData>(ownerStockistAction, null)
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="stockist_id" value={row.id} />
      <input type="hidden" name="return_path" value={returnPath} />
      {row.status === 'approved' && (
        <button
          type="submit"
          name="intent"
          value="still_there"
          disabled={pending}
          className="inline-flex h-8 items-center gap-1 rounded-lg bg-brand-black px-3 font-subhead text-xs font-semibold text-white hover:bg-charcoal disabled:opacity-60"
        >
          {pending && <Loader2 className="size-3 animate-spin" aria-hidden="true" />}
          Still There
        </button>
      )}
      <button
        type="submit"
        name="intent"
        value="remove"
        disabled={pending}
        className="inline-flex h-8 items-center rounded-lg border border-charcoal/20 px-3 font-subhead text-xs font-semibold text-brand-black hover:bg-[#f5f5f7] disabled:opacity-60"
      >
        Remove
      </button>
      {state?.ok && state.message && <span className="font-body text-xs text-charcoal">{state.message}</span>}
      {state && !state.ok && (
        <span role="alert" className="font-body text-xs text-red-600">
          {state.error}
        </span>
      )}
    </form>
  )
}

function AddStore(props: Pick<Props, 'productKind' | 'productId' | 'returnPath'>) {
  const [open, setOpen] = useState(false)
  const [state, action, pending] = useActionState<StockistState, FormData>(addStockistAction, null)
  const [formKey, setFormKey] = useState(0)
  const errors = state && !state.ok ? (state.fieldErrors ?? {}) : {}

  if (!open) {
    return (
      <div className="space-y-2">
        {state?.ok && <p className="font-body text-sm text-charcoal">{state.message}</p>}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-charcoal/20 px-3 font-subhead text-sm font-semibold text-brand-black hover:bg-[#f5f5f7]"
        >
          <Plus className="size-4" aria-hidden="true" />
          Add a Store
        </button>
      </div>
    )
  }

  return (
    <form
      key={formKey}
      action={action}
      className="space-y-3 rounded-lg border border-charcoal/10 bg-[#fafafa] p-4"
    >
      <Hidden {...props} />
      <StoreFields idPrefix={`store-${props.productId}`} errors={errors} />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-black px-4 font-subhead text-sm font-semibold text-white hover:bg-charcoal disabled:opacity-60"
        >
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          Send for Review
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false)
            setFormKey((k) => k + 1)
          }}
          className="font-subhead text-sm font-semibold text-charcoal-soft hover:text-brand-black"
        >
          Cancel
        </button>
        {state?.ok && <p className="font-body text-sm text-charcoal">{state.message}</p>}
        {state && !state.ok && (
          <p role="alert" className="font-body text-sm text-red-600">
            {state.error}
          </p>
        )}
      </div>
    </form>
  )
}

export function WhereToBuyPanel({ productKind, productId, returnPath, rows, compact }: Props) {
  const Heading = compact ? 'h4' : 'h2'
  return (
    <section className="space-y-3" data-testid="where-to-buy-panel">
      <div>
        <Heading className="font-subhead text-base font-semibold text-brand-black">Where to Buy</Heading>
        <p className="font-body text-xs text-charcoal-soft mt-0.5">
          Stores that carry this product. We look at each one before it shows. Tap Still There when you know it’s on the
          shelf, so shoppers see a recent date.
        </p>
      </div>

      {rows.length > 0 && (
        <ul className="divide-y divide-charcoal/10 rounded-lg border border-charcoal/10">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3" data-stockist-status={row.status}>
              <div className="min-w-0 space-y-0.5">
                <p className="font-body text-sm text-brand-black">{row.storeLine}</p>
                <p className="font-body text-xs text-charcoal-soft">
                  {row.statusLabel}
                  {row.dateLine ? ` · ${row.dateLine}` : ''}
                </p>
                {row.warning && <p className="font-body text-xs font-semibold text-amber-700">{row.warning}</p>}
              </div>
              <RowActions row={row} returnPath={returnPath} />
            </li>
          ))}
        </ul>
      )}

      <AddStore productKind={productKind} productId={productId} returnPath={returnPath} />
    </section>
  )
}
