'use client'

// =============================================================================
// The product editor (ticket 222, board R3-6)
// =============================================================================
// One form for a new product and for an existing one. A new product is saved
// as a draft first, then the seller lands on the edit page to add photos or the
// download file and send it for review. Photos and files sit outside this form
// (ProductPhotos, ProductFilesPanel) because they save as soon as they upload.
// =============================================================================

import { useActionState, useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'

import type { ProductActionState } from '@/lib/marketplace/productSave'
import { archiveProductAction } from '@/lib/actions/marketplace/updateProduct'
import { isProductDepartment } from '@/lib/marketplace/departments'
import {
  RESTRICTED_CONDITIONS,
  RESTRICTED_CONFIRM_LABEL,
  RESTRICTED_TITLES,
  restrictedCategoryFor,
} from '@/lib/marketplace/restricted'
import { OptionalTag, RequiredNote, RequiredTag } from '@/components/forms/Field'
import { DepartmentTypeFields } from '@/components/marketplace/DepartmentTypeFields'
import { VariantsEditor, type EditorOption, type EditorVariant } from './VariantsEditor'

export interface EditorShippingProfile {
  id: string
  listing_id: string
  name: string
  base_cents: number
}

export interface EditorProduct {
  id: string
  listing_id: string
  product_kind: 'physical' | 'digital'
  name: string
  description: string
  department: string
  product_type: string
  tags: string
  compare_at_price: string
  low_stock_threshold: number | null
  shipping_profile_id: string | null
  return_policy_days: number
  return_policy_note: string
  restricted_category: string | null
  restricted_attested: boolean
  made_with_ai: boolean
  status: string
}

export const BUYER_PROTECTION_TEXT =
  'Whatever you choose here, buyers can always get a refund when an item arrives damaged, defective or wrong, never arrives, or is not as described.'

const RETURN_CHOICES = [
  { value: 0, label: 'No Returns, Defects Covered' },
  { value: 14, label: '14 Days' },
  { value: 30, label: '30 Days' },
] as const

const inputCls =
  'w-full h-10 rounded-lg border border-charcoal/20 bg-white px-3 font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold'
const labelCls = 'block font-subhead text-sm font-semibold text-brand-black'
const legendCls = 'font-subhead text-base font-semibold text-brand-black'

function FieldError({ id, text }: { id: string; text?: string }) {
  if (!text) return null
  return (
    <p id={id} role="alert" className="font-body text-xs text-red-600">
      {text}
    </p>
  )
}

const dollars = (cents: number) => (cents / 100).toFixed(2)

export function ProductEditor({
  action,
  listings,
  defaultListingId,
  product,
  options,
  variants,
  shippingProfiles,
}: {
  action: (prev: unknown, formData: FormData) => Promise<ProductActionState>
  /** Pages the seller can add to. A new product picks one; an existing one keeps its own. */
  listings: { id: string; name: string }[]
  /** The page the seller came from, such as the sell page's Add Your First Product. */
  defaultListingId?: string
  product?: EditorProduct
  options: EditorOption[]
  variants: EditorVariant[]
  shippingProfiles: EditorShippingProfile[]
}) {
  const router = useRouter()
  const [state, formAction, isPending] = useActionState(action, null)
  const [archiving, startArchive] = useTransition()
  const [archiveError, setArchiveError] = useState<string | null>(null)

  const [listingId, setListingId] = useState(
    product?.listing_id ?? defaultListingId ?? (listings.length === 1 ? listings[0]!.id : '')
  )
  const [kind, setKind] = useState<'physical' | 'digital'>(product?.product_kind ?? 'physical')
  const [department, setDepartment] = useState(product?.department ?? '')
  const [productType, setProductType] = useState(product?.product_type ?? '')
  const pageProfiles = shippingProfiles.filter((p) => p.listing_id === listingId)
  const [profile, setProfile] = useState(product?.shipping_profile_id ?? (pageProfiles[0]?.id ?? 'new'))

  const restricted = isProductDepartment(department) ? restrictedCategoryFor(department, productType || null) : null
  const attestedBefore = Boolean(product?.restricted_attested && product.restricted_category === restricted)

  useEffect(() => {
    if (state && 'success' in state && !product) {
      router.push(`/dashboard/products/${state.productId}/edit?created=1`)
    } else if (state && 'success' in state) {
      router.refresh()
    }
  }, [state, product, router])

  const fieldErrors: Partial<Record<string, string>> = state && 'fieldErrors' in state ? (state.fieldErrors ?? {}) : {}
  const isNew = !product

  function archive() {
    if (!product) return
    setArchiveError(null)
    startArchive(async () => {
      const result = await archiveProductAction(product.id)
      if ('error' in result) setArchiveError(result.error)
      else router.push('/dashboard/products?archived=1')
    })
  }

  return (
    <form action={formAction} className="space-y-8" noValidate>
      {product && <input type="hidden" name="product_id" value={product.id} />}
      {product && <input type="hidden" name="listing_id" value={product.listing_id} />}
      <input type="hidden" name="product_kind" value={kind} />

      <SaveMessage state={state} />
      <RequiredNote />

      {isNew && (
        <div className="space-y-1">
          <label htmlFor="listing_id" className={labelCls}>
            Page
            <RequiredTag />
          </label>
          <select
            id="listing_id"
            name="listing_id"
            value={listingId}
            onChange={(e) => {
              setListingId(e.target.value)
              const first = shippingProfiles.find((p) => p.listing_id === e.target.value)
              setProfile(first?.id ?? 'new')
            }}
            aria-required="true"
            aria-invalid={fieldErrors.listing_id ? true : undefined}
            aria-describedby={fieldErrors.listing_id ? 'listing-error' : undefined}
            className={inputCls}
          >
            <option value="">Choose a page</option>
            {listings.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
          <FieldError id="listing-error" text={fieldErrors.listing_id} />
        </div>
      )}

      <fieldset className="space-y-2">
        <legend className={legendCls}>What Are You Selling?</legend>
        {isNew ? (
          <div className="flex flex-wrap gap-3">
            {(['physical', 'digital'] as const).map((k) => (
              <label
                key={k}
                className={`flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-3 ${
                  kind === k ? 'border-amber-gold bg-amber-gold/10' : 'border-charcoal/20'
                }`}
              >
                <input
                  type="radio"
                  // No name: the hidden product_kind field carries the choice,
                  // and the strict schema refuses any field it doesn't know.
                  value={k}
                  checked={kind === k}
                  onChange={() => setKind(k)}
                  className="accent-amber-gold"
                />
                <span className="font-subhead text-sm font-semibold text-brand-black">
                  {k === 'physical' ? 'A Physical Product' : 'A Digital Download'}
                </span>
              </label>
            ))}
          </div>
        ) : (
          <p className="font-body text-sm text-charcoal-soft">
            {kind === 'physical' ? 'A Physical Product' : 'A Digital Download'}
          </p>
        )}
        <FieldError id="kind-error" text={fieldErrors.product_kind} />
      </fieldset>

      <fieldset className="space-y-4">
        <legend className={legendCls}>Basics</legend>
        <div className="space-y-1">
          <label htmlFor="name" className={labelCls}>
            Product Name
            <RequiredTag />
          </label>
          <input
            id="name"
            name="name"
            maxLength={200}
            defaultValue={product?.name ?? ''}
            placeholder="Handmade Candle Set"
            aria-required="true"
            aria-invalid={fieldErrors.name ? true : undefined}
            aria-describedby={fieldErrors.name ? 'name-error' : undefined}
            className={inputCls}
          />
          <FieldError id="name-error" text={fieldErrors.name} />
        </div>
        <div className="space-y-1">
          <label htmlFor="description" className={labelCls}>
            Description
            <OptionalTag />
          </label>
          <textarea
            id="description"
            name="description"
            rows={5}
            maxLength={5000}
            defaultValue={product?.description ?? ''}
            placeholder="Materials, size, how to use it, what comes in the box."
            className={`${inputCls} h-auto py-2`}
          />
          <FieldError id="description-error" text={fieldErrors.description} />
        </div>
        <DepartmentTypeFields
          defaultDepartment={product?.department}
          defaultType={product?.product_type}
          errors={fieldErrors}
          onChange={(d, t) => {
            setDepartment(d)
            setProductType(t)
          }}
        />
        <div className="space-y-1">
          <label htmlFor="tags" className={labelCls}>
            Tags
            <OptionalTag />
          </label>
          <input
            id="tags"
            name="tags"
            defaultValue={product?.tags ?? ''}
            placeholder="candles, handmade, gifts"
            className={inputCls}
          />
          <p className="font-body text-xs text-charcoal-faint">Up to 10, separated by commas.</p>
        </div>
      </fieldset>

      <VariantsEditor
        productKind={kind}
        initialOptions={options}
        initialVariants={variants}
        defaultLowStock={product?.low_stock_threshold ?? null}
        errors={fieldErrors}
      />

      <div className="space-y-1 max-w-xs">
        <label htmlFor="compare_at_price" className={labelCls}>
          Compare-At Price $
          <OptionalTag />
        </label>
        <input
          id="compare_at_price"
          name="compare_at_price"
          inputMode="decimal"
          defaultValue={product?.compare_at_price ?? ''}
          placeholder="0.00"
          aria-invalid={fieldErrors.compare_at_price ? true : undefined}
          aria-describedby={fieldErrors.compare_at_price ? 'compare-error' : undefined}
          className={inputCls}
        />
        <p className="font-body text-xs text-charcoal-faint">A higher original price, shown crossed out.</p>
        <FieldError id="compare-error" text={fieldErrors.compare_at_price} />
      </div>

      {kind === 'physical' && (
        <fieldset className="space-y-3">
          <legend className={legendCls}>Shipping</legend>
          <div className="space-y-1">
            <label htmlFor="shipping_profile_id" className={labelCls}>
              Shipping Profile
              <RequiredTag />
            </label>
            <select
              id="shipping_profile_id"
              name="shipping_profile_id"
              value={profile}
              onChange={(e) => setProfile(e.target.value)}
              aria-required="true"
              aria-invalid={fieldErrors.shipping_profile_id ? true : undefined}
              aria-describedby={fieldErrors.shipping_profile_id ? 'profile-error' : undefined}
              className={inputCls}
            >
              {pageProfiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}, ${dollars(p.base_cents)}
                </option>
              ))}
              <option value="new">Create a New Profile</option>
            </select>
            <FieldError id="profile-error" text={fieldErrors.shipping_profile_id} />
          </div>
          {profile === 'new' && (
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-charcoal/10 p-4 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="new_profile_name" className={labelCls}>
                  Profile Name
                  <RequiredTag />
                </label>
                <input
                  id="new_profile_name"
                  name="new_profile_name"
                  maxLength={80}
                  placeholder="Standard Shipping"
                  aria-required="true"
                  aria-invalid={fieldErrors.new_profile_name ? true : undefined}
                  aria-describedby={fieldErrors.new_profile_name ? 'new-profile-name-error' : undefined}
                  className={inputCls}
                />
                <FieldError id="new-profile-name-error" text={fieldErrors.new_profile_name} />
              </div>
              <div className="space-y-1">
                <label htmlFor="new_profile_base" className={labelCls}>
                  First Item $
                  <OptionalTag />
                </label>
                <input id="new_profile_base" name="new_profile_base" inputMode="decimal" placeholder="6.00" className={inputCls} />
                <FieldError id="new-profile-base-error" text={fieldErrors.new_profile_base} />
              </div>
              <div className="space-y-1">
                <label htmlFor="new_profile_additional" className={labelCls}>
                  Each Extra Item $
                  <OptionalTag />
                </label>
                <input
                  id="new_profile_additional"
                  name="new_profile_additional"
                  inputMode="decimal"
                  placeholder="2.00"
                  className={inputCls}
                />
                <FieldError id="new-profile-additional-error" text={fieldErrors.new_profile_additional} />
              </div>
              <div className="space-y-1">
                <label htmlFor="new_profile_days_min" className={labelCls}>
                  Days to Ship, Fastest
                </label>
                <select id="new_profile_days_min" name="new_profile_days_min" defaultValue="1" className={inputCls}>
                  {Array.from({ length: 10 }, (_, i) => (
                    <option key={i} value={String(i + 1)}>
                      {i + 1} {i === 0 ? 'Day' : 'Days'}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="new_profile_days_max" className={labelCls}>
                  Days to Ship, Slowest
                </label>
                <select id="new_profile_days_max" name="new_profile_days_max" defaultValue="3" className={inputCls}>
                  {Array.from({ length: 10 }, (_, i) => (
                    <option key={i} value={String(i + 1)}>
                      {i + 1} {i === 0 ? 'Day' : 'Days'}
                    </option>
                  ))}
                </select>
                <FieldError id="new-profile-days-error" text={fieldErrors.new_profile_days_max} />
              </div>
            </div>
          )}
        </fieldset>
      )}

      <fieldset className="space-y-3">
        <legend className={legendCls}>Returns</legend>
        <div className="flex flex-wrap gap-3">
          {RETURN_CHOICES.map((c) => (
            <label key={c.value} className="flex cursor-pointer items-center gap-2">
              <input
                type="radio"
                name="return_policy_days"
                value={String(c.value)}
                defaultChecked={(product?.return_policy_days ?? 30) === c.value}
                className="accent-amber-gold"
              />
              <span className="font-body text-sm text-charcoal">{c.label}</span>
            </label>
          ))}
        </div>
        <FieldError id="returns-error" text={fieldErrors.return_policy_days} />
        <div className="space-y-1">
          <label htmlFor="return_policy_note" className={labelCls}>
            Return Note
            <OptionalTag />
          </label>
          <input
            id="return_policy_note"
            name="return_policy_note"
            maxLength={300}
            defaultValue={product?.return_policy_note ?? ''}
            placeholder="Unworn items in their box."
            className={inputCls}
          />
        </div>
        <p className="rounded-lg bg-[#f5f5f7] px-3 py-2 font-body text-xs text-charcoal-soft">{BUYER_PROTECTION_TEXT}</p>
      </fieldset>

      {restricted && (
        <fieldset className="space-y-2 rounded-lg border border-amber-gold/40 bg-amber-gold/10 p-4" data-restricted={restricted}>
          <legend className={`${legendCls} px-1`}>{RESTRICTED_TITLES[restricted]} Has Extra Rules</legend>
          <ul className="list-disc space-y-1 pl-5 font-body text-sm text-charcoal">
            {RESTRICTED_CONDITIONS[restricted].map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <label className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              name="restricted_attest"
              value="1"
              defaultChecked={attestedBefore}
              key={restricted}
              className="size-4 accent-amber-gold"
            />
            <span className="font-subhead text-sm font-semibold text-brand-black">
              {RESTRICTED_CONFIRM_LABEL}
              <RequiredTag />
            </span>
          </label>
        </fieldset>
      )}

      {kind === 'digital' && (
        <fieldset className="space-y-1">
          <legend className={legendCls}>Made with AI</legend>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              name="made_with_ai"
              value="1"
              defaultChecked={product?.made_with_ai ?? false}
              className="size-4 accent-amber-gold"
            />
            <span className="font-body text-sm text-charcoal">AI made a real part of what buyers download.</span>
          </label>
          <p className="font-body text-xs text-charcoal-faint">Spelling and grammar tools don&apos;t count.</p>
        </fieldset>
      )}

      <FieldError id="form-error" text={fieldErrors.form} />

      <div className="flex flex-wrap items-center gap-3 border-t border-charcoal/10 pt-6">
        {isNew ? (
          <SubmitButton intent="draft" pending={isPending} primary>
            Save and Add Photos
          </SubmitButton>
        ) : (
          <>
            <SubmitButton intent="review" pending={isPending} primary>
              Send for Review
            </SubmitButton>
            <SubmitButton intent="draft" pending={isPending}>
              Save Draft
            </SubmitButton>
            {product?.status !== 'archived' && (
              <button
                type="button"
                onClick={archive}
                disabled={archiving}
                className="ml-auto inline-flex h-11 items-center gap-2 rounded-full px-4 font-subhead text-sm text-charcoal-soft hover:bg-charcoal/5 disabled:opacity-60"
              >
                {archiving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                Archive
              </button>
            )}
          </>
        )}
      </div>
      {archiveError && (
        <p role="alert" className="font-body text-xs text-red-600">
          {archiveError}
        </p>
      )}
    </form>
  )
}

function SubmitButton({
  intent,
  pending,
  primary = false,
  children,
}: {
  intent: 'draft' | 'review'
  pending: boolean
  primary?: boolean
  children: React.ReactNode
}) {
  return (
    <button
      type="submit"
      name="intent"
      value={intent}
      disabled={pending}
      className={`inline-flex h-11 min-h-[44px] items-center gap-2 rounded-full px-6 font-subhead text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
        primary ? 'bg-brand-black text-white hover:bg-charcoal' : 'border border-charcoal/20 text-brand-black hover:bg-charcoal/5'
      }`}
    >
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  )
}

function SaveMessage({ state }: { state: ProductActionState }) {
  // The buttons sit at the bottom of a long form and this message at the top,
  // so bring it into view (and focus) each time a save comes back.
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!state || !el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    el.focus({ preventScroll: true })
  }, [state])
  if (!state) return null
  return (
    <div ref={ref} tabIndex={-1} className="scroll-mt-24 outline-none">
      <SaveMessageBody state={state} />
    </div>
  )
}

function SaveMessageBody({ state }: { state: NonNullable<ProductActionState> }) {
  if ('error' in state) {
    return (
      <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3">
        <p className="font-subhead text-sm text-red-700">{state.error}</p>
      </div>
    )
  }
  if (state.problems?.length) {
    return (
      <div role="status" className="rounded-lg border border-amber-gold/40 bg-amber-gold/10 px-4 py-3 space-y-1">
        <p className="font-subhead text-sm font-semibold text-brand-black">Saved. Before It Can Go for Review:</p>
        <ul className="list-disc pl-5 font-body text-sm text-charcoal">
          {state.problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </div>
    )
  }
  const text =
    state.status !== 'active'
      ? 'Saved as a Draft.'
      : state.reviewStatus === 'approved'
        ? 'Saved. Your Product Is Live.'
        : 'Sent for Review. It Shows in the Shop Once It Is Approved.'
  return (
    <div role="status" className="rounded-lg border border-green-200 bg-green-50 px-4 py-3">
      <p className="font-subhead text-sm text-green-800">{text}</p>
    </div>
  )
}
