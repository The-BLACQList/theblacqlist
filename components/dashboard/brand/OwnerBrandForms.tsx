'use client'

// Ticket 212: what a brand's approved claimant can change. The brand's
// description, website and city; each product's description, size and price
// range. Department, type, photos and Listed/Hidden stay with the founder.

import { useActionState, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'

import {
  saveOwnedBrandAction,
  saveOwnedProductAction,
  type BrandClaimState,
} from '@/lib/actions/marketplace/brandClaims'

const inputCls =
  'w-full h-11 px-3 rounded-lg border border-charcoal/20 bg-white font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/60 aria-[invalid=true]:border-red-400'
const textareaCls =
  'w-full px-3 py-2.5 rounded-lg border border-charcoal/20 bg-white font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/60 resize-y'

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block font-subhead text-sm font-semibold text-brand-black">
        {label}
      </label>
      {children}
      {error && <p className="font-body text-xs text-red-600">{error}</p>}
    </div>
  )
}

function SaveRow({ state, pending }: { state: BrandClaimState; pending: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-black px-4 font-subhead text-sm font-semibold text-white hover:bg-charcoal disabled:opacity-60"
      >
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
        Save
      </button>
      {state?.ok && <p className="font-body text-sm text-charcoal">Saved.</p>}
      {state && !state.ok && (
        <p role="alert" className="font-body text-sm text-red-600">
          {state.error}
        </p>
      )}
    </div>
  )
}

const errs = (s: BrandClaimState) => (s && !s.ok ? (s.fieldErrors ?? {}) : {})

export function OwnerBrandForm({
  brand,
}: {
  brand: { id: string; description: string | null; website_url: string | null; city: string | null; state: string | null }
}) {
  const [state, action, pending] = useActionState(saveOwnedBrandAction, null)
  const e = errs(state)
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="brand_id" value={brand.id} />
      <Field id="description" label="About the Brand" error={e.description}>
        <textarea id="description" name="description" rows={5} defaultValue={brand.description ?? ''} className={textareaCls} />
      </Field>
      <Field id="website_url" label="Website" error={e.website_url}>
        <input
          id="website_url"
          name="website_url"
          type="url"
          placeholder="https://"
          defaultValue={brand.website_url ?? ''}
          className={inputCls}
        />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field id="city" label="City" error={e.city}>
          <input id="city" name="city" defaultValue={brand.city ?? ''} className={inputCls} />
        </Field>
        <Field id="state" label="State" error={e.state}>
          <input id="state" name="state" defaultValue={brand.state ?? ''} className={inputCls} />
        </Field>
      </div>
      <SaveRow state={state} pending={pending} />
    </form>
  )
}

const dollars = (cents: number) => (cents / 100).toFixed(2)

export function OwnerProductForm({
  brandId,
  product,
}: {
  brandId: string
  product: {
    id: string
    name: string
    description: string | null
    size_text: string | null
    price_low_cents: number
    price_high_cents: number
  }
}) {
  const [state, action, pending] = useActionState(saveOwnedProductAction, null)
  const e = errs(state)
  const id = (f: string) => `${f}-${product.id}`
  return (
    <form action={action} className="space-y-4 rounded-xl border border-charcoal/10 bg-white p-5">
      <input type="hidden" name="brand_id" value={brandId} />
      <input type="hidden" name="product_id" value={product.id} />
      <h3 className="font-subhead text-base font-semibold text-brand-black">{product.name}</h3>
      <Field id={id('description')} label="Description" error={e.description}>
        <textarea
          id={id('description')}
          name="description"
          rows={3}
          defaultValue={product.description ?? ''}
          className={textareaCls}
        />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field id={id('size_text')} label="Size" error={e.size_text}>
          <input id={id('size_text')} name="size_text" defaultValue={product.size_text ?? ''} className={inputCls} />
        </Field>
        <Field id={id('price_low')} label="Lowest Price ($)" error={e.price_low}>
          <input
            id={id('price_low')}
            name="price_low"
            inputMode="decimal"
            defaultValue={dollars(product.price_low_cents)}
            aria-invalid={e.price_low ? true : undefined}
            className={inputCls}
          />
        </Field>
        <Field id={id('price_high')} label="Highest Price ($)" error={e.price_high}>
          <input
            id={id('price_high')}
            name="price_high"
            inputMode="decimal"
            defaultValue={dollars(product.price_high_cents)}
            aria-invalid={e.price_high ? true : undefined}
            className={inputCls}
          />
        </Field>
      </div>
      <SaveRow state={state} pending={pending} />
    </form>
  )
}
