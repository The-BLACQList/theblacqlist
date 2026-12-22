'use client'

// Ticket 213: Where to Buy, for the product's owner. The stores they've added,
// each with its review state and how fresh it is, Still There and Remove, and
// a form to add another. New stores wait for the founder before they show.

import { useActionState, useState } from 'react'
import { Loader2, Plus } from 'lucide-react'

import { addStockistAction, ownerStockistAction, type StockistState } from '@/lib/actions/marketplace/stockists'

import { useLookNew } from '@/components/signed-in/LookNew'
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
  const lookNew = useLookNew()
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
          aria-label={lookNew ? `Still There, ${row.storeLine}` : undefined}
          className={cn('inline-flex h-8 items-center gap-1 rounded-lg bg-brand-black px-3 font-subhead text-xs font-semibold text-white hover:bg-charcoal disabled:opacity-60', N_SECONDARY)}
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
        aria-label={lookNew ? `Remove, ${row.storeLine}` : undefined}
        className={cn('inline-flex h-8 items-center rounded-lg border border-charcoal/20 px-3 font-subhead text-xs font-semibold text-brand-black hover:bg-[#f5f5f7] disabled:opacity-60', N_LINK, 'look-new:h-auto look-new:border-0 look-new:px-2 look-new:hover:bg-transparent')}
      >
        Remove
      </button>
      {state?.ok && state.message && <span role={lookNew ? 'status' : undefined} className={cn('font-body text-xs text-charcoal', N_HINT)}>{state.message}</span>}
      {state && !state.ok && (
        <span role="alert" className={cn('font-body text-xs text-red-600', N_ERROR)}>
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
        {state?.ok && <p role="status" className={cn('font-body text-sm text-charcoal', N_BODY)}>{state.message}</p>}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn('inline-flex h-9 items-center gap-1.5 rounded-lg border border-charcoal/20 px-3 font-subhead text-sm font-semibold text-brand-black hover:bg-[#f5f5f7]', N_SECONDARY)}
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
      className="space-y-3 rounded-lg border border-charcoal/10 bg-[#fafafa] p-4 look-new:space-y-4 look-new:rounded-xl look-new:border-[#E7E6EB] look-new:bg-white"
    >
      <Hidden {...props} />
      <StoreFields idPrefix={`store-${props.productId}`} errors={errors} />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className={cn('inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-black px-4 font-subhead text-sm font-semibold text-white hover:bg-charcoal disabled:opacity-60', N_PRIMARY)}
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
          className={cn('font-subhead text-sm font-semibold text-charcoal-soft hover:text-brand-black', N_LINK)}
        >
          Cancel
        </button>
        {state?.ok && <p role="status" className={cn('font-body text-sm text-charcoal', N_BODY)}>{state.message}</p>}
        {state && !state.ok && (
          <p role="alert" className={cn('font-body text-sm text-red-600', N_ERROR)}>
            {state.error}
          </p>
        )}
      </div>
    </form>
  )
}

export function WhereToBuyPanel({ productKind, productId, returnPath, rows, compact }: Props) {
  const lookNew = useLookNew()
  const Heading = compact ? (lookNew ? 'h3' : 'h4') : 'h2'
  return (
    <section className="space-y-3" data-testid="where-to-buy-panel">
      <div>
        <Heading className={cn('font-subhead text-base font-semibold text-brand-black', N_H2)}>Where to Buy</Heading>
        <p className={cn('font-body text-xs text-charcoal-soft mt-0.5', N_BODY)}>
          Stores that carry this product. We look at each one before it shows. {lookNew ? 'Choose' : 'Tap'} Still There
          when you know it’s on the shelf, so shoppers see a recent date.
        </p>
      </div>

      {rows.length > 0 && (
        <ul className="divide-y divide-charcoal/10 rounded-lg border border-charcoal/10 look-new:divide-[#E7E6EB] look-new:rounded-xl look-new:border-[#E7E6EB]">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3" data-stockist-status={row.status}>
              <div className="min-w-0 space-y-0.5">
                <p className="font-body text-sm text-brand-black look-new:font-subhead look-new:text-base look-new:font-semibold look-new:text-ink">{row.storeLine}</p>
                <p className={cn('font-body text-xs text-charcoal-soft', N_HINT)}>
                  {row.statusLabel}
                  {row.dateLine ? ` · ${row.dateLine}` : ''}
                </p>
                {row.warning && <p className="font-body text-xs font-semibold text-amber-700 look-new:font-subhead look-new:text-sm look-new:text-ink">{row.warning}</p>}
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
