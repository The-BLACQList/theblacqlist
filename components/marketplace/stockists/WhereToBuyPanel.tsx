'use client'

// Ticket 213: Where to Buy, for the product's owner. The stores they've added,
// each with its review state and how fresh it is, Still There and Remove, and
// a form to add another. New stores wait for the founder before they show.

import { useActionState, useState } from 'react'
import { Loader2, Plus } from 'lucide-react'

import { addStockistAction, ownerStockistAction, type StockistState } from '@/lib/actions/marketplace/stockists'

import { N_BODY, N_ERROR, N_H2, N_HINT, N_LINK, N_PRIMARY, N_SECONDARY } from '@/components/signed-in/shop/look'
import { cn } from '@/lib/utils'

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
          aria-label={`Still There, ${row.storeLine}`}
          className={cn('inline-flex items-center gap-1 font-subhead disabled:opacity-60', N_SECONDARY)}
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
        aria-label={`Remove, ${row.storeLine}`}
        className={cn('rounded-lg border-charcoal/20 font-subhead disabled:opacity-60', N_LINK, 'h-auto border-0 px-2 hover:bg-transparent')}
      >
        Remove
      </button>
      {state?.ok && state.message && <span role="status" className={N_HINT}>{state.message}</span>}
      {state && !state.ok && (
        <span role="alert" className={N_ERROR}>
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
        {state?.ok && <p role="status" className={cn('font-body', N_BODY)}>{state.message}</p>}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn('inline-flex items-center gap-1.5 font-subhead', N_SECONDARY)}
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
      className="border p-4 space-y-4 rounded-xl border-[#E7E6EB] bg-white"
    >
      <Hidden {...props} />
      <StoreFields idPrefix={`store-${props.productId}`} errors={errors} />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className={cn('inline-flex items-center gap-1.5 font-subhead disabled:opacity-60', N_PRIMARY)}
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
          className={cn('font-subhead', N_LINK)}
        >
          Cancel
        </button>
        {state?.ok && <p role="status" className={cn('font-body', N_BODY)}>{state.message}</p>}
        {state && !state.ok && (
          <p role="alert" className={N_ERROR}>
            {state.error}
          </p>
        )}
      </div>
    </form>
  )
}

export function WhereToBuyPanel({ productKind, productId, returnPath, rows, compact }: Props) {
  const Heading = compact ? 'h3' : 'h2'
  return (
    <section className="space-y-3" data-testid="where-to-buy-panel">
      <div>
        <Heading className={N_H2}>Where to Buy</Heading>
        <p className={cn('font-body mt-0.5', N_BODY)}>
          Stores that carry this product. We look at each one before it shows. Choose Still There
          when you know it’s on the shelf, so shoppers see a recent date.
        </p>
      </div>

      {rows.length > 0 && (
        <ul className="border divide-y divide-[#E7E6EB] rounded-xl border-[#E7E6EB]">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3" data-stockist-status={row.status}>
              <div className="min-w-0 space-y-0.5">
                <p className="font-subhead text-base font-semibold text-ink">{row.storeLine}</p>
                <p className={N_HINT}>
                  {row.statusLabel}
                  {row.dateLine ? ` · ${row.dateLine}` : ''}
                </p>
                {row.warning && <p className="font-semibold font-subhead text-sm text-ink">{row.warning}</p>}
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
