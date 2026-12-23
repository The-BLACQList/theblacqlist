'use client'

// Ticket 213: the founder adds a store for any product, usually an unclaimed
// directory brand's. The row starts pending like every other.

import { useActionState, useState } from 'react'
import { Loader2 } from 'lucide-react'

import { ADMIN_PRIMARY } from '@/components/admin/adminClasses'
import { MK_CARD, MK_LINK } from '@/components/admin/marketplace/look'
import { KIT_WORDS } from '@/components/admin/refresh/buttons'
import { StoreFields } from '@/components/marketplace/stockists/StoreFields'
import { N_ERROR, N_INPUT, N_LABEL } from '@/components/signed-in/shop/look'
import { adminAddStockistAction, type StockistState } from '@/lib/actions/marketplace/stockists'

export type ProductOption = { value: string; label: string }

export function AdminAddStockist({ products }: { products: ProductOption[] }) {
  const [state, action, pending] = useActionState<StockistState, FormData>(
    adminAddStockistAction,
    null
  )
  const [formKey, setFormKey] = useState(0)
  const errors = state && !state.ok ? (state.fieldErrors ?? {}) : {}

  return (
    <form
      key={formKey}
      action={action}
      className={`border bg-white p-5 space-y-5 ${MK_CARD}`}
    >
      <div className="space-y-1">
        <label
          htmlFor="admin-stockist-product"
          className={`block font-subhead ${N_LABEL}`}
        >
          Product
        </label>
        <select
          id="admin-stockist-product"
          name="product"
          defaultValue=""
          aria-invalid={errors.product ? true : undefined}
          aria-describedby={errors.product ? 'admin-stockist-product-error' : undefined}
          className={`w-full h-10 border font-body ${N_INPUT} aria-[invalid=true]:border-2 aria-[invalid=true]:border-[#9E2A2A]`}
        >
          <option value="">Pick a Product</option>
          {products.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
        {errors.product && (
          <p
            id="admin-stockist-product-error"
            className={N_ERROR}
          >
            {errors.product}
          </p>
        )}
      </div>
      <StoreFields idPrefix="admin-stockist" errors={errors} />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className={`inline-flex items-center gap-1.5 disabled:opacity-60 ${ADMIN_PRIMARY}`}
        >
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          Add Store
        </button>
        {state?.ok && (
          <p role="status" className={`font-body ${KIT_WORDS}`}>
            Added. Approve it in Waiting to show it.{' '}
            <button
              type="button"
              onClick={() => setFormKey((k) => k + 1)}
              className={MK_LINK}
            >
              Add Another
            </button>
          </p>
        )}
        {state && !state.ok && (
          <p role="alert" className={N_ERROR}>
            {state.error}
          </p>
        )}
      </div>
    </form>
  )
}
