'use client'

// Ticket 212: what a brand's approved claimant can change. The brand's
// description, website and city; each product's description, size and price
// range. Department, type, photos and Listed/Hidden stay with the founder.

import { useActionState, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'

import { useLookNew } from '@/components/signed-in/LookNew'
import { N_BODY, N_ERROR, N_H2, N_HINT, N_INPUT, N_LABEL, N_PRIMARY, N_SECONDARY } from '@/components/signed-in/shop/look'
import { cn } from '@/lib/utils'
import {
  saveOwnedBrandAction,
  saveOwnedProductAction,
  type BrandClaimState,
} from '@/lib/actions/marketplace/brandClaims'

const badCls = 'look-new:aria-[invalid=true]:border-2 look-new:aria-[invalid=true]:border-[#9E2A2A]'
const inputCls = cn(
  'w-full h-11 px-3 rounded-lg border border-charcoal/20 bg-white font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/60 aria-[invalid=true]:border-red-400',
  N_INPUT,
  badCls
)
const textareaCls = cn(
  'w-full px-3 py-2.5 rounded-lg border border-charcoal/20 bg-white font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/60 resize-y',
  N_INPUT,
  'look-new:py-3',
  badCls
)

function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string
  label: string
  /** Words under the label in the new look, where today has a placeholder or "($)". */
  hint?: string
  error?: string
  children: ReactNode
}) {
  const lookNew = useLookNew()
  return (
    <div className="space-y-1">
      <label htmlFor={id} className={cn('block font-subhead text-sm font-semibold text-brand-black', N_LABEL)}>
        {label}
      </label>
      {lookNew && hint && (
        <p id={`${id}-hint`} className={N_HINT}>
          {hint}
        </p>
      )}
      {children}
      {error && (
        <p id={lookNew ? `${id}-error` : undefined} className={cn('font-body text-xs text-red-600', N_ERROR)}>
          {error}
        </p>
      )}
    </div>
  )
}

function SaveRow({
  state,
  pending,
  item,
  quiet = false,
}: {
  state: BrandClaimState
  pending: boolean
  /** What Save saves, for its name in the new look. */
  item?: string
  quiet?: boolean
}) {
  const lookNew = useLookNew()
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="submit"
        disabled={pending}
        aria-label={lookNew && item ? `Save, ${item}` : undefined}
        className={cn(
          'inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-black px-4 font-subhead text-sm font-semibold text-white hover:bg-charcoal disabled:opacity-60',
          quiet ? N_SECONDARY : N_PRIMARY
        )}
      >
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
        Save
      </button>
      {state?.ok && (
        <p role={lookNew ? 'status' : undefined} className={cn('font-body text-sm text-charcoal', N_BODY)}>
          Saved.
        </p>
      )}
      {state && !state.ok && (
        <p role="alert" className={cn('font-body text-sm text-red-600', N_ERROR)}>
          {state.error}
        </p>
      )}
    </div>
  )
}

const errs = (s: BrandClaimState): Record<string, string> => (s && !s.ok ? (s.fieldErrors ?? {}) : {})

/** The new look ties each field to its hint and its error (rule 30). */
const tied = (on: boolean, id: string, error?: string, hint = false) =>
  on
    ? {
        'aria-invalid': error ? true : undefined,
        'aria-describedby': [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined,
      }
    : {}

export function OwnerBrandForm({
  brand,
}: {
  brand: { id: string; description: string | null; website_url: string | null; city: string | null; state: string | null }
}) {
  const [state, action, pending] = useActionState(saveOwnedBrandAction, null)
  const e = errs(state)
  const lookNew = useLookNew()
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="brand_id" value={brand.id} />
      <Field id="description" label="About the Brand" error={e.description}>
        <textarea
          id="description"
          name="description"
          rows={5}
          defaultValue={brand.description ?? ''}
          {...tied(lookNew, 'description', e.description)}
          className={textareaCls}
        />
      </Field>
      <Field id="website_url" label="Website" hint="It starts with https." error={e.website_url}>
        <input
          id="website_url"
          name="website_url"
          type="url"
          placeholder={lookNew ? undefined : 'https://'}
          {...tied(lookNew, 'website_url', e.website_url, true)}
          defaultValue={brand.website_url ?? ''}
          className={inputCls}
        />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field id="city" label="City" error={e.city}>
          <input id="city" name="city" defaultValue={brand.city ?? ''} {...tied(lookNew, 'city', e.city)} className={inputCls} />
        </Field>
        <Field id="state" label="State" error={e.state}>
          <input id="state" name="state" defaultValue={brand.state ?? ''} {...tied(lookNew, 'state', e.state)} className={inputCls} />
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
  const lookNew = useLookNew()
  const id = (f: string) => `${f}-${product.id}`
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="brand_id" value={brandId} />
      <input type="hidden" name="product_id" value={product.id} />
      <h3 className={cn('font-subhead text-base font-semibold text-brand-black', N_H2)}>{product.name}</h3>
      <Field id={id('description')} label="Description" error={e.description}>
        <textarea
          id={id('description')}
          name="description"
          rows={3}
          defaultValue={product.description ?? ''}
          {...tied(lookNew, id('description'), e.description)}
          className={textareaCls}
        />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 look-new:items-end">
        <Field id={id('size_text')} label="Size" error={e.size_text}>
          <input id={id('size_text')} name="size_text" defaultValue={product.size_text ?? ''} {...tied(lookNew, id('size_text'), e.size_text)} className={inputCls} />
        </Field>
        <Field id={id('price_low')} label={lookNew ? 'Lowest Price' : 'Lowest Price ($)'} hint="In dollars." error={e.price_low}>
          <input
            id={id('price_low')}
            name="price_low"
            inputMode="decimal"
            defaultValue={dollars(product.price_low_cents)}
            aria-invalid={e.price_low ? true : undefined}
            {...tied(lookNew, id('price_low'), e.price_low, true)}
            className={inputCls}
          />
        </Field>
        <Field id={id('price_high')} label={lookNew ? 'Highest Price' : 'Highest Price ($)'} hint="In dollars." error={e.price_high}>
          <input
            id={id('price_high')}
            name="price_high"
            inputMode="decimal"
            defaultValue={dollars(product.price_high_cents)}
            aria-invalid={e.price_high ? true : undefined}
            {...tied(lookNew, id('price_high'), e.price_high, true)}
            className={inputCls}
          />
        </Field>
      </div>
      <SaveRow state={state} pending={pending} item={product.name} quiet />
    </form>
  )
}
