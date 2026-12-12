'use client'

// Ticket 213: the founder adds a store for any product, usually an unclaimed
// directory brand's. The row starts pending like every other.

import { useActionState, useState } from 'react'
import { Loader2 } from 'lucide-react'

import { StoreFields } from '@/components/marketplace/stockists/StoreFields'
import { adminAddStockistAction, type StockistState } from '@/lib/actions/marketplace/stockists'

export type ProductOption = { value: string; label: string }

export function AdminAddStockist({ products }: { products: ProductOption[] }) {
  const [state, action, pending] = useActionState<StockistState, FormData>(adminAddStockistAction, null)
  const [formKey, setFormKey] = useState(0)
  const errors = state && !state.ok ? (state.fieldErrors ?? {}) : {}

  return (
    <form
      key={formKey}
      action={action}
      className="space-y-3 rounded-xl border border-charcoal/10 bg-white p-5"
    >
      <div className="space-y-1">
        <label htmlFor="admin-stockist-product" className="block font-subhead text-xs font-semibold text-brand-black">
          Product
        </label>
        <select
          id="admin-stockist-product"
          name="product"
          defaultValue=""
          aria-invalid={errors.product ? true : undefined}
          className="w-full h-10 rounded-lg border border-charcoal/20 bg-white px-2 font-body text-sm text-brand-black"
        >
          <option value="">Pick a Product</option>
          {products.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
        {errors.product && <p className="font-body text-xs text-red-600">{errors.product}</p>}
      </div>
      <StoreFields idPrefix="admin-stockist" errors={errors} />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-black px-4 font-subhead text-sm font-semibold text-white hover:bg-charcoal disabled:opacity-60"
        >
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          Add Store
        </button>
        {state?.ok && (
          <p className="font-body text-sm text-charcoal">
            {state.message}{' '}
            <button
              type="button"
              onClick={() => setFormKey((k) => k + 1)}
              className="font-subhead font-semibold text-amber hover:text-light-gold"
            >
              Add Another
            </button>
          </p>
        )}
        {state && !state.ok && (
          <p role="alert" className="font-body text-sm text-red-600">
            {state.error}
          </p>
        )}
      </div>
    </form>
  )
}
