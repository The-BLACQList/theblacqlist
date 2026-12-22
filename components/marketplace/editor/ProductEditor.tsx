'use client'

// =============================================================================
// The product editor (ticket 222, board R3-6; redesign B, 2026-12-15)
// =============================================================================
// One page for a new product and for an existing one, with a checklist rail:
//
//   * Sections: Basics, Photos, Price and Stock, Shipping and Returns, More
//     Options. A section that is done when the page loads starts folded to one
//     line with a check, and opens again when a save finds an error in it.
//   * The quiet first save: on a new product, typing a name makes the draft
//     (startProductDraftAction), so photos open on the same screen. The URL
//     moves to /new?draft=<id> and the page keeps what the seller typed.
//   * Shipping and returns start from the shop's own settings on the sell
//     page. The seller changes them for one product only if they want to.
//   * The rail lists what's left before Send for Review. Each item opens its
//     section and puts the cursor on the field. On a phone it is a bar at the
//     bottom of the screen.
//
// Photos and files save as soon as they upload, so the pages pass them in as
// `photosSlot`. They sit inside this form, which is why Enter never submits it.
// =============================================================================

import { useActionState, useEffect, useRef, useState, useTransition, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Check, ChevronDown, Circle, CircleCheck, ImagePlus, Loader2 } from 'lucide-react'

import type { ProductActionState } from '@/lib/marketplace/productSave'
import { archiveProductAction, updateProductAction } from '@/lib/actions/marketplace/updateProduct'
import { startProductDraftAction } from '@/lib/actions/marketplace/startProductDraft'
import { isProductDepartment } from '@/lib/marketplace/departments'
import { PRODUCT_REAL_MIN, isRealSlot } from '@/lib/marketplace/photoPolicy'
import {
  RESTRICTED_CONDITIONS,
  RESTRICTED_CONFIRM_LABEL,
  RESTRICTED_TITLES,
  restrictedCategoryFor,
} from '@/lib/marketplace/restricted'
import { OptionalTag, RequiredNote, RequiredTag } from '@/components/forms/Field'
import { DepartmentTypeFields } from '@/components/marketplace/DepartmentTypeFields'
import { ErrorSummary } from '@/components/signed-in/kit/FormSection'
import { Switch } from '@/components/signed-in/kit/Switch'
import { useLookNew } from '@/components/signed-in/LookNew'
import { FieldErrorText } from '@/components/signed-in/shop/FieldErrorText'
import {
  N_BODY,
  N_CARD,
  N_CHECK,
  N_CHOICE,
  N_H2,
  N_HINT,
  N_INPUT,
  N_LABEL,
  N_NOTE,
  N_PRIMARY,
  N_PROBLEM,
  N_SECONDARY,
} from '@/components/signed-in/shop/look'
import { FRESH_FOOD_NOTE, SELLER_DEPARTMENTS } from '@/lib/marketplace/prohibited'
import { cn } from '@/lib/utils'
import { VariantsEditor, priceLooksValid, type EditorOption, type EditorVariant } from './VariantsEditor'
import type { EditorPhoto, EditorPhotoVariant } from './ProductPhotos'
import type { EditorFile } from './ProductFilesPanel'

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

const inputCls = cn(
  'w-full h-10 rounded-lg border border-charcoal/20 bg-white px-3 font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold',
  N_INPUT,
  'look-new:aria-[invalid=true]:border-2 look-new:aria-[invalid=true]:border-[#9E2A2A]'
)
const labelCls = cn('block font-subhead text-sm font-semibold text-brand-black', N_LABEL)
const legendCls = cn('font-subhead text-base font-semibold text-brand-black', N_H2)
const hintCls = cn('font-body text-xs text-charcoal-faint', N_HINT)
const checkCls = cn('size-4 accent-amber-gold', N_CHECK)

/** The ids that describe a field: its hint, its error, or nothing. */
const says = (...ids: (string | false | null | undefined)[]) => ids.filter(Boolean).join(' ') || undefined

export type SectionKey = 'basics' | 'photos' | 'price' | 'shipping' | 'more'

/** Where a checklist item or a save problem is fixed: a section and a field id. */
export interface FixTarget {
  section: SectionKey | null
  field: string
}

interface CheckItem {
  key: string
  label: string
  done: boolean
  target: FixTarget
}

const FIELD_SECTIONS: Partial<Record<string, SectionKey>> = {
  listing_id: 'basics',
  product_kind: 'basics',
  name: 'basics',
  description: 'basics',
  department: 'basics',
  product_type: 'basics',
  made_with_ai: 'basics',
  options: 'price',
  shipping_profile_id: 'shipping',
  new_profile_name: 'shipping',
  new_profile_base: 'shipping',
  new_profile_additional: 'shipping',
  new_profile_days_min: 'shipping',
  new_profile_days_max: 'shipping',
  return_policy_days: 'shipping',
  return_policy_note: 'shipping',
  tags: 'more',
  compare_at_price: 'more',
  low_stock_threshold: 'more',
}

/** The section a field error belongs to. */
export function sectionOf(field: string): SectionKey | null {
  if (field === 'variants' || field.startsWith('variants.') || field.startsWith('variant')) return 'price'
  return FIELD_SECTIONS[field] ?? null
}

/** Where a "before it can go for review" problem from the server is fixed. */
export function problemTarget(problem: string): FixTarget {
  if (/shipping profile/i.test(problem)) return { section: 'shipping', field: 'shipping_profile_id' }
  if (/conditions for this category/i.test(problem)) return { section: null, field: 'restricted_attest' }
  return { section: 'photos', field: 'product-photos' }
}

const FieldError = FieldErrorText

/** The new look's hint, as words under the label (rule 27). Today it is a placeholder. */
function Hint({ id, children }: { id: string; children: ReactNode }) {
  return useLookNew() ? (
    <p id={id} className={hintCls}>
      {children}
    </p>
  ) : null
}

/** The field a save error links to in the new look's summary. */
export function errorFieldId(key: string): string {
  const row = /^variants\.(\d+)/.exec(key)
  if (row) return `variant-${row[1]}-price`
  if (key === 'variants') return 'variant-0-price'
  if (key === 'options') return 'section-price'
  if (key === 'product_kind') return 'section-basics'
  return key
}

const dollars = (cents: number) => (cents / 100).toFixed(2)

/** Enter in a text box never submits: photos and options sit inside this form. */
function isTextInput(el: EventTarget | null): el is HTMLInputElement {
  return el instanceof HTMLInputElement && !['checkbox', 'radio', 'submit', 'button', 'file'].includes(el.type)
}

export function ProductEditor({
  action,
  listings,
  defaultListingId,
  product,
  options,
  variants,
  shippingProfiles,
  photos = [],
  photoVariants = [],
  files = [],
  photosSlot,
  shopReturnDays = null,
  stageLabel,
  autosave = false,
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
  /** Saved photos, for the checklist. ProductPhotos itself comes in photosSlot. */
  photos?: EditorPhoto[]
  photoVariants?: EditorPhotoVariant[]
  files?: EditorFile[]
  /** ProductPhotos, and the files panel for a download, once the product exists. */
  photosSlot?: ReactNode
  /** The return days the shop set on the sell page. */
  shopReturnDays?: 0 | 14 | 30 | null
  /** Draft, In Review, Live and so on, from the server. */
  stageLabel?: string
  /** A new product: make the draft once the seller types a name. */
  autosave?: boolean
}) {
  const router = useRouter()
  const lookNew = useLookNew()
  const [archiving, startArchive] = useTransition()
  const [archiveError, setArchiveError] = useState<string | null>(null)

  // ── The draft ──────────────────────────────────────────────────────────────
  const [draftId, setDraftId] = useState<string | null>(null)
  const productId = product?.id ?? draftId
  const draftPromise = useRef<Promise<string | null> | null>(null)
  const [drafting, setDrafting] = useState(false)
  const [draftError, setDraftError] = useState<string | null>(null)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const [now, setNow] = useState(0)
  useEffect(() => {
    if (savedAt === null) return
    const t = setInterval(() => setNow(Date.now()), 20_000)
    return () => clearInterval(t)
  }, [savedAt])

  // ── Fields the checklist reads ─────────────────────────────────────────────
  const [listingId, setListingId] = useState(
    product?.listing_id ?? defaultListingId ?? (listings.length === 1 ? listings[0]!.id : '')
  )
  const [kind, setKind] = useState<'physical' | 'digital'>(product?.product_kind ?? 'physical')
  const [name, setName] = useState(product?.name ?? '')
  const [department, setDepartment] = useState(product?.department ?? '')
  const [productType, setProductType] = useState(product?.product_type ?? '')
  const pageProfiles = shippingProfiles.filter((p) => p.listing_id === listingId)
  const [profile, setProfile] = useState(product?.shipping_profile_id ?? pageProfiles[0]?.id ?? 'new')
  const [newProfileName, setNewProfileName] = useState('')
  const [returnDays, setReturnDays] = useState<number>(product?.return_policy_days ?? shopReturnDays ?? 30)
  const initialActive = variants.filter((v) => v.is_active)
  const [priceReady, setPriceReady] = useState(
    initialActive.length > 0 && initialActive.every((v) => priceLooksValid(v.price))
  )
  const [tracksStock, setTracksStock] = useState(
    variants.length === 0 || variants.some((v) => v.stock_mode === 'tracked')
  )
  const [showSku, setShowSku] = useState(variants.some((v) => v.sku.trim() !== ''))

  const restricted = isProductDepartment(department) ? restrictedCategoryFor(department, productType || null) : null
  const attestedBefore = Boolean(product?.restricted_attested && product.restricted_category === restricted)
  // The tick belongs to 1 category: moving to another clears it.
  const [attestFor, setAttestFor] = useState<string | null>(attestedBefore ? restricted : null)
  const attest = restricted !== null && attestFor === restricted

  // ── The checklist ──────────────────────────────────────────────────────────
  const physical = kind === 'physical'
  const real = photos.filter((p) => isRealSlot(p.kind) && p.review_status === 'ok' && p.confirmed)
  const unticked = photos.some((p) => isRealSlot(p.kind) && p.review_status === 'ok' && !p.confirmed)
  const fileReady = files.length > 0 && !files.some((f) => f.scan_status === 'flagged')
  const photoTarget: FixTarget = { section: 'photos', field: 'product-photos' }
  const basicsDone = name.trim().length >= 2 && Boolean(department) && Boolean(productType)
  const shippingDone = !physical || (profile === 'new' ? newProfileName.trim() !== '' : Boolean(profile))

  const items: CheckItem[] = [
    { key: 'name', label: 'Name', done: name.trim().length >= 2, target: { section: 'basics', field: 'name' } },
    {
      key: 'department',
      label: 'Department and Type',
      done: Boolean(department) && Boolean(productType),
      target: { section: 'basics', field: department ? 'product_type' : 'department' },
    },
    { key: 'price', label: 'Price', done: priceReady, target: { section: 'price', field: 'variant-0-price' } },
  ]
  if (physical) {
    items.push(
      { key: 'main', label: 'Real Main Photo', done: real.some((p) => p.kind === 'main'), target: photoTarget },
      { key: 'more', label: '1 More Real Photo', done: real.length >= PRODUCT_REAL_MIN, target: photoTarget }
    )
    if (unticked) items.push({ key: 'tick', label: 'Real Photo Tick', done: false, target: photoTarget })
    for (const v of photoVariants) {
      if (!v.is_active || !v.looks_different) continue
      items.push({
        key: `variant-${v.id}`,
        label: `Real Photo of ${v.label}`,
        done: real.some((p) => p.variant_id === v.id),
        target: photoTarget,
      })
    }
    items.push({
      key: 'shipping',
      label: 'Shipping Profile',
      done: shippingDone,
      target: { section: 'shipping', field: profile === 'new' ? 'new_profile_name' : 'shipping_profile_id' },
    })
  } else {
    items.push({ key: 'file', label: 'Download File', done: fileReady, target: photoTarget })
  }
  if (restricted) {
    items.push({
      key: 'restricted',
      label: 'Category Conditions',
      done: attest,
      target: { section: null, field: 'restricted_attest' },
    })
  }
  const left = items.filter((i) => !i.done)

  // ── Sections ───────────────────────────────────────────────────────────────
  const photosDone = items.filter((i) => i.target === photoTarget).every((i) => i.done)
  const [open, setOpen] = useState<Record<Exclude<SectionKey, 'shipping'>, boolean>>(() => ({
    basics: !basicsDone,
    photos: !photosDone,
    price: !priceReady,
    more: false,
  }))
  const [changing, setChanging] = useState(physical && profile === 'new')

  // The new look shows the shop's own choices in the fields: nothing to unfold.
  const showShipping = changing || lookNew

  function goTo(t: FixTarget) {
    if (t.section === 'shipping') setChanging(true)
    else if (t.section) setOpen((o) => ({ ...o, [t.section as string]: true }))
    requestAnimationFrame(() => {
      const el = document.getElementById(t.field)
      if (!el) return
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el.focus({ preventScroll: true })
    })
  }

  // ── Saving ─────────────────────────────────────────────────────────────────
  // useActionState runs the latest function it was given, so `action` can
  // change from create to update once the draft exists.
  async function submit(prev: ProductActionState, fd: FormData): Promise<ProductActionState> {
    let id = (fd.get('product_id') as string | null) || null
    // Clicked while the quiet first save is still on its way: wait for it,
    // so 1 product is made, not 2.
    if (!id && draftPromise.current) {
      id = await draftPromise.current
      if (id) fd.set('product_id', id)
    }
    const result = id ? await updateProductAction(prev, fd) : await action(prev, fd)
    if (result && 'success' in result) {
      setSavedAt(Date.now())
      setNow(Date.now())
      if (!id) {
        setDraftId(result.productId)
        router.replace(`/dashboard/products/new?draft=${result.productId}`, { scroll: false })
      } else {
        router.refresh()
      }
    } else if (result && 'fieldErrors' in result && result.fieldErrors) {
      const keys = Object.keys(result.fieldErrors)
      setOpen((o) => {
        const next = { ...o }
        for (const k of keys) {
          const s = sectionOf(k)
          if (s && s !== 'shipping') next[s] = true
        }
        return next
      })
      if (keys.some((k) => sectionOf(k) === 'shipping')) setChanging(true)
    }
    return result
  }
  const [state, formAction, isPending] = useActionState(submit, null)
  const fieldErrors: Partial<Record<string, string>> = state && 'fieldErrors' in state ? (state.fieldErrors ?? {}) : {}

  function startDraft(page = listingId) {
    if (!autosave || productId || draftPromise.current) return
    const trimmed = name.trim()
    if (trimmed.length < 2) return
    if (!page) {
      setDraftError('Choose a page, then your photos open here.')
      return
    }
    setDraftError(null)
    setDrafting(true)
    draftPromise.current = startProductDraftAction({ listing_id: page, product_kind: kind, name: trimmed })
      .then((r) => {
        setDrafting(false)
        if ('error' in r) {
          setDraftError(r.error)
          draftPromise.current = null
          return null
        }
        setDraftId(r.productId)
        setSavedAt(Date.now())
        setNow(Date.now())
        router.replace(`/dashboard/products/new?draft=${r.productId}`, { scroll: false })
        return r.productId
      })
      .catch(() => {
        setDrafting(false)
        setDraftError('The draft did not save. Check your connection and try again.')
        draftPromise.current = null
        return null
      })
  }

  function archive() {
    if (!product) return
    setArchiveError(null)
    startArchive(async () => {
      const result = await archiveProductAction(product.id)
      if ('error' in result) setArchiveError(result.error)
      else router.push('/dashboard/products?archived=1')
    })
  }

  // A refused save keeps what they typed on screen, so the line can't still say Saved.
  const refused = !isPending && state !== null && !('success' in state)
  const savedText = refused
    ? 'Changes Not Saved'
    : savedAt !== null
      ? now - savedAt < 60_000
        ? 'Saved Just Now'
        : `Saved at ${new Date(savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
      : productId
        ? 'Saved'
        : 'Not Saved Yet'
  const statusLabel = stageLabel ?? (productId ? 'Draft' : 'New Product')

  const currentProfile = pageProfiles.find((p) => p.id === profile)
  const usesShop =
    (!physical || profile === pageProfiles[0]?.id) && (shopReturnDays === null || returnDays === shopReturnDays)
  const returnLabel = RETURN_CHOICES.find((c) => c.value === returnDays)?.label ?? `${returnDays} Days`

  return (
    <form
      action={formAction}
      noValidate
      onKeyDown={(e) => {
        if (e.key !== 'Enter' || !isTextInput(e.target)) return
        e.preventDefault()
        if (e.target.id === 'name') startDraft()
      }}
      className="grid grid-cols-1 gap-6 pb-28 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start lg:pb-0 look-new:pb-0 look-new:lg:grid-cols-[minmax(0,1fr)_300px]"
    >
      <div className="min-w-0 space-y-4 look-new:space-y-6">
        {productId && <input type="hidden" name="product_id" value={productId} />}
        {productId && <input type="hidden" name="listing_id" value={product?.listing_id ?? listingId} />}
        <input type="hidden" name="product_kind" value={kind} />

        {/* In the new look the page's header carries the status pill. */}
        <p
          className={cn('font-subhead text-xs font-semibold text-charcoal-soft', N_HINT, 'look-new:font-normal')}
          data-save-status
        >
          {lookNew ? savedText : `${statusLabel} · ${savedText}`}
        </p>
        <SaveMessage state={state} onGo={goTo} />
        <RequiredNote />

        {/* ── Basics ── */}
        <Section
          id="basics"
          title="Basics"
          done={basicsDone}
          open={open.basics}
          onToggle={() => setOpen((o) => ({ ...o, basics: !o.basics }))}
          summary={name.trim() || undefined}
        >
          {!productId && (
            <div className="space-y-1">
              <label htmlFor="listing_id" className={labelCls}>
                {lookNew ? 'Sold By' : 'Page'}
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
                  setChanging(physical && !first)
                  if (e.target.value) startDraft(e.target.value)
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
            <legend className={labelCls}>What Are You Selling?</legend>
            {!productId ? (
              <div className="flex flex-wrap gap-3">
                {(['physical', 'digital'] as const).map((k) => (
                  <label
                    key={k}
                    className={cn(
                      'flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-3',
                      kind === k
                        ? 'border-amber-gold bg-amber-gold/10 look-new:border-ink look-new:bg-[#ECEBEF]'
                        : 'border-charcoal/20 look-new:border-[#85838A]',
                      N_CHOICE,
                      'look-new:rounded-xl look-new:max-sm:w-full'
                    )}
                  >
                    <input
                      type="radio"
                      // No name: the hidden product_kind field carries the choice,
                      // and the strict schema refuses any field it doesn't know.
                      value={k}
                      checked={kind === k}
                      onChange={() => {
                        setKind(k)
                        setChanging(k === 'physical' && profile === 'new')
                      }}
                      className={cn('accent-amber-gold', N_CHECK)}
                    />
                    <span className={cn('font-subhead text-sm font-semibold text-brand-black', N_LABEL)}>
                      {k === 'physical' ? 'A Physical Product' : 'A Digital Download'}
                    </span>
                  </label>
                ))}
              </div>
            ) : (
              <p className={cn('font-body text-sm text-charcoal-soft', N_BODY)}>
                {kind === 'physical' ? 'A Physical Product' : 'A Digital Download'}
              </p>
            )}
            <FieldError id="kind-error" text={fieldErrors.product_kind} />
          </fieldset>

          <div className="space-y-1">
            <label htmlFor="name" className={labelCls}>
              Product Name
              <RequiredTag />
            </label>
            <Hint id="name-hint">What shoppers will search for.</Hint>
            <input
              id="name"
              name="name"
              maxLength={200}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => startDraft()}
              placeholder={lookNew ? undefined : 'Handmade Candle Set'}
              aria-required="true"
              aria-invalid={fieldErrors.name ? true : undefined}
              aria-describedby={says(lookNew && 'name-hint', fieldErrors.name && 'name-error')}
              className={inputCls}
            />
            <FieldError id="name-error" text={fieldErrors.name} />
          </div>
          <div className="space-y-1">
            <label htmlFor="description" className={labelCls}>
              Description
              <OptionalTag />
            </label>
            <Hint id="description-hint">What it is, what is in it and how big it is.</Hint>
            <textarea
              id="description"
              name="description"
              rows={4}
              maxLength={5000}
              defaultValue={product?.description ?? ''}
              placeholder={lookNew ? undefined : 'Materials, size, how to use it, what comes in the box.'}
              aria-describedby={says(lookNew && 'description-hint', lookNew && fieldErrors.description && 'description-error')}
              className={cn(inputCls, 'h-auto py-2 look-new:h-auto look-new:py-3')}
            />
            <FieldError id="description-error" text={fieldErrors.description} />
          </div>
          <DepartmentTypeFields
            defaultDepartment={product?.department}
            defaultType={product?.product_type}
            departments={SELLER_DEPARTMENTS}
            note={FRESH_FOOD_NOTE}
            errors={fieldErrors}
            onChange={(d, t) => {
              setDepartment(d)
              setProductType(t)
            }}
          />
          {kind === 'digital' && (
            <fieldset className="space-y-1">
              <legend className={labelCls}>Made with AI</legend>
              <label className={cn('flex items-center gap-2', N_CHOICE)}>
                <input
                  type="checkbox"
                  name="made_with_ai"
                  value="1"
                  defaultChecked={product?.made_with_ai ?? false}
                  className={checkCls}
                />
                <span className={cn('font-body text-sm text-charcoal', N_BODY)}>AI made a real part of what buyers download.</span>
              </label>
              <p className={hintCls}>Spelling and grammar tools don&apos;t count.</p>
            </fieldset>
          )}
        </Section>

        {restricted && (
          <fieldset
            className={cn('space-y-2 rounded-xl border border-amber-gold/40 bg-amber-gold/10 p-5', N_CARD)}
            data-restricted={restricted}
          >
            <legend className={cn(legendCls, 'px-1 look-new:float-left look-new:mb-2 look-new:w-full look-new:px-0')}>{RESTRICTED_TITLES[restricted]} Has Extra Rules</legend>
            <ul className={cn('list-disc space-y-1 pl-5 font-body text-sm text-charcoal', N_BODY, 'look-new:clear-both')}>
              {RESTRICTED_CONDITIONS[restricted].map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
            <label className={cn('flex items-center gap-2 pt-1', N_CHOICE)}>
              <input
                id="restricted_attest"
                type="checkbox"
                name="restricted_attest"
                value="1"
                checked={attest}
                onChange={(e) => setAttestFor(e.target.checked ? restricted : null)}
                className={checkCls}
              />
              <span className={cn('font-subhead text-sm font-semibold text-brand-black', N_LABEL)}>
                {RESTRICTED_CONFIRM_LABEL}
                <RequiredTag />
              </span>
            </label>
          </fieldset>
        )}

        {/* ── Photos ── */}
        <Section
          id="photos"
          title={physical ? 'Photos' : 'Images and Download File'}
          done={photosDone}
          open={open.photos}
          onToggle={() => setOpen((o) => ({ ...o, photos: !o.photos }))}
          summary={
            physical
              ? `${real.length} Real ${real.length === 1 ? 'Photo' : 'Photos'}`
              : `${files.length} ${files.length === 1 ? 'File' : 'Files'}`
          }
        >
          {photosSlot ? (
            <div id="product-photos" tabIndex={-1} className="space-y-6 outline-none">
              {photosSlot}
            </div>
          ) : (
            <div
              id="product-photos"
              tabIndex={-1}
              data-photos-waiting
              className="flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-charcoal/20 bg-[#f5f5f7] px-6 py-10 text-center outline-none look-new:border look-new:border-[#85838A] look-new:bg-white"
            >
              {drafting ? (
                <Loader2 className="size-8 animate-spin text-charcoal-faint look-new:text-charcoal" aria-hidden="true" />
              ) : (
                <ImagePlus className="size-8 text-charcoal-faint look-new:text-charcoal" aria-hidden="true" />
              )}
              <p className={cn('font-subhead text-sm font-semibold text-charcoal', N_LABEL)}>
                {drafting ? 'Saving Your Draft' : 'Type a Product Name and Photos Open Here'}
              </p>
              <p className={cn('font-body text-xs text-charcoal-soft', N_BODY)}>
                Your draft saves on its own once it has a name. Nothing shows in the Shop until you send it for
                review.
              </p>
              <FieldError text={draftError ?? undefined} />
            </div>
          )}
        </Section>

        {/* ── Price and Stock ── */}
        <Section
          id="price"
          title="Price and Stock"
          done={priceReady}
          open={open.price}
          onToggle={() => setOpen((o) => ({ ...o, price: !o.price }))}
          summary={priceReady ? 'Price Set' : undefined}
        >
          <VariantsEditor
            productKind={kind}
            initialOptions={options}
            initialVariants={variants}
            defaultLowStock={product?.low_stock_threshold ?? null}
            errors={fieldErrors}
            showSku={showSku}
            showLowStock={false}
            onPriceReady={setPriceReady}
            onTracksStock={setTracksStock}
          />
          {lookNew && (
            <Switch id="use-skus" label="Use SKUs" sub="Your own stock codes." checked={showSku} onCheckedChange={setShowSku} />
          )}
        </Section>

        {/* ── Shipping and Returns ── */}
        <section
          data-section="shipping"
          data-section-done={shippingDone ? 'true' : 'false'}
          className={cn('space-y-3 rounded-xl border border-charcoal/10 bg-white p-5', N_CARD, 'look-new:space-y-4')}
        >
          <div className="flex flex-wrap items-center gap-3">
            {!lookNew && (shippingDone ? <DoneDot /> : <TodoDot />)}
            <h2 className={legendCls}>{physical ? 'Shipping and Returns' : 'Returns'}</h2>
            {!showShipping && (
              <p className="ml-auto font-subhead text-xs text-charcoal-soft">
                {usesShop ? 'Your Shop Settings' : 'Set for This Product'} ·{' '}
                <button
                  type="button"
                  onClick={() => setChanging(true)}
                  className="font-semibold text-brand-black underline underline-offset-2"
                  data-testid="shipping-change"
                >
                  Change
                </button>
              </p>
            )}
          </div>
          {!showShipping && (
            <div className="space-y-0.5 pl-9 font-body text-sm text-charcoal" data-shipping-summary>
              {physical && currentProfile && (
                <p>
                  Ships With {currentProfile.name}, ${dollars(currentProfile.base_cents)}
                </p>
              )}
              <p>Returns: {returnLabel}</p>
            </div>
          )}
          <div hidden={!showShipping} className="space-y-4">
            {physical && (
              <div className="space-y-3">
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
                  <div className="grid grid-cols-1 gap-3 rounded-lg border border-charcoal/10 p-4 sm:grid-cols-2 look-new:gap-4 look-new:rounded-xl look-new:border-[#E7E6EB]">
                    <div className="space-y-1 sm:col-span-2">
                      <label htmlFor="new_profile_name" className={labelCls}>
                        Profile Name
                        <RequiredTag />
                      </label>
                      <Hint id="new-profile-name-hint">Such as Standard Shipping.</Hint>
                      <input
                        id="new_profile_name"
                        name="new_profile_name"
                        maxLength={80}
                        placeholder={lookNew ? undefined : 'Standard Shipping'}
                        value={newProfileName}
                        onChange={(e) => setNewProfileName(e.target.value)}
                        aria-required="true"
                        aria-invalid={fieldErrors.new_profile_name ? true : undefined}
                        aria-describedby={says(lookNew && 'new-profile-name-hint', fieldErrors.new_profile_name && 'new-profile-name-error')}
                        className={inputCls}
                      />
                      <FieldError id="new-profile-name-error" text={fieldErrors.new_profile_name} />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="new_profile_base" className={labelCls}>
                        {lookNew ? 'First Item' : 'First Item $'}
                        <OptionalTag />
                      </label>
                      <Hint id="new-profile-base-hint">In dollars.</Hint>
                      <input
                        id="new_profile_base"
                        name="new_profile_base"
                        inputMode="decimal"
                        placeholder={lookNew ? undefined : '6.00'}
                        aria-invalid={lookNew && fieldErrors.new_profile_base ? true : undefined}
                        aria-describedby={says(lookNew && 'new-profile-base-hint', lookNew && fieldErrors.new_profile_base && 'new-profile-base-error')}
                        className={inputCls}
                      />
                      <FieldError id="new-profile-base-error" text={fieldErrors.new_profile_base} />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="new_profile_additional" className={labelCls}>
                        {lookNew ? 'Each Extra Item' : 'Each Extra Item $'}
                        <OptionalTag />
                      </label>
                      <Hint id="new-profile-additional-hint">In dollars.</Hint>
                      <input
                        id="new_profile_additional"
                        name="new_profile_additional"
                        inputMode="decimal"
                        placeholder={lookNew ? undefined : '2.00'}
                        aria-invalid={lookNew && fieldErrors.new_profile_additional ? true : undefined}
                        aria-describedby={says(lookNew && 'new-profile-additional-hint', lookNew && fieldErrors.new_profile_additional && 'new-profile-additional-error')}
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
              </div>
            )}

            <fieldset
              id={lookNew ? 'return_policy_days' : undefined}
              tabIndex={lookNew ? -1 : undefined}
              className="space-y-2 outline-none"
            >
              <legend className={labelCls}>Returns</legend>
              <div className="flex flex-wrap gap-3 look-new:gap-x-6 look-new:gap-y-0">
                {RETURN_CHOICES.map((c) => (
                  <label key={c.value} className={cn('flex cursor-pointer items-center gap-2', N_CHOICE)}>
                    <input
                      type="radio"
                      name="return_policy_days"
                      value={String(c.value)}
                      checked={returnDays === c.value}
                      onChange={() => setReturnDays(c.value)}
                      className={cn('accent-amber-gold', N_CHECK)}
                    />
                    <span className={cn('font-body text-sm text-charcoal', N_BODY, 'look-new:text-ink')}>{c.label}</span>
                  </label>
                ))}
              </div>
              <FieldError id="returns-error" text={fieldErrors.return_policy_days} />
            </fieldset>
            <div className="space-y-1">
              <label htmlFor="return_policy_note" className={labelCls}>
                Return Note
                <OptionalTag />
              </label>
              <Hint id="return-note-hint">Such as unworn items in their box.</Hint>
              <input
                id="return_policy_note"
                name="return_policy_note"
                maxLength={300}
                defaultValue={product?.return_policy_note ?? ''}
                placeholder={lookNew ? undefined : 'Unworn items in their box.'}
                aria-describedby={says(lookNew && 'return-note-hint')}
                className={inputCls}
              />
            </div>
          </div>
          <p className={cn('rounded-lg bg-[#f5f5f7] px-3 py-2 font-body text-xs text-charcoal-soft', N_BODY, 'look-new:bg-transparent look-new:p-0')}>
            {BUYER_PROTECTION_TEXT}
          </p>
        </section>

        {/* ── More Options ── */}
        <Section
          id="more"
          title="More Options"
          open={open.more}
          onToggle={() => setOpen((o) => ({ ...o, more: !o.more }))}
          summary={`Tags, Compare-At Price, Low Stock Alert${lookNew ? '' : ', SKU'}`}
        >
          <div className="space-y-1">
            <label htmlFor="tags" className={labelCls}>
              Tags
              <OptionalTag />
            </label>
            <Hint id="tags-hint">Up to 10, separated by commas.</Hint>
            <input
              id="tags"
              name="tags"
              defaultValue={product?.tags ?? ''}
              placeholder={lookNew ? undefined : 'candles, handmade, gifts'}
              aria-describedby={says(lookNew && 'tags-hint')}
              className={inputCls}
            />
            {!lookNew && <p className={hintCls}>Up to 10, separated by commas.</p>}
          </div>
          <div className="max-w-xs space-y-1">
            <label htmlFor="compare_at_price" className={labelCls}>
              {lookNew ? 'Compare-At Price' : 'Compare-At Price $'}
              <OptionalTag />
            </label>
            <Hint id="compare-hint">In dollars. A higher original price, shown crossed out.</Hint>
            <input
              id="compare_at_price"
              name="compare_at_price"
              inputMode="decimal"
              defaultValue={product?.compare_at_price ?? ''}
              placeholder={lookNew ? undefined : '0.00'}
              aria-invalid={fieldErrors.compare_at_price ? true : undefined}
              aria-describedby={says(lookNew && 'compare-hint', fieldErrors.compare_at_price && 'compare-error')}
              className={inputCls}
            />
            {!lookNew && <p className={hintCls}>A higher original price, shown crossed out.</p>}
            <FieldError id="compare-error" text={fieldErrors.compare_at_price} />
          </div>
          {tracksStock && (
            <div className="max-w-xs space-y-1">
              <label htmlFor="low_stock_threshold" className={labelCls}>
                Low Stock Alert
                <OptionalTag />
              </label>
              <Hint id="low-stock-hint">The stock level that counts as low for each item.</Hint>
              <input
                id="low_stock_threshold"
                name="low_stock_threshold"
                type="number"
                min={0}
                max={1000}
                defaultValue={product?.low_stock_threshold ?? ''}
                placeholder={lookNew ? undefined : '5'}
                aria-invalid={lookNew && fieldErrors.low_stock_threshold ? true : undefined}
                aria-describedby={says(lookNew && 'low-stock-hint', lookNew && fieldErrors.low_stock_threshold && 'low-stock-error')}
                className={inputCls}
              />
              {!lookNew && <p className={hintCls}>The stock level that counts as low for each item.</p>}
              <FieldError id="low-stock-error" text={fieldErrors.low_stock_threshold} />
            </div>
          )}
          {!lookNew && (
            <label className="flex flex-wrap items-center gap-2">
              <input
                type="checkbox"
                checked={showSku}
                onChange={(e) => setShowSku(e.target.checked)}
                className={checkCls}
              />
              <span className="font-subhead text-sm font-semibold text-brand-black">Use SKUs</span>
              <span className="font-body text-xs text-charcoal-faint">Your own stock codes, shown under Price and Stock.</span>
            </label>
          )}
        </Section>

        <FieldError id="form-error" text={fieldErrors.form} />

        {/* Phone: Save Draft and Archive sit at the end; Send for Review is in the bar. */}
        {!lookNew && (
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <SubmitButton intent="draft" pending={isPending} className="lg:hidden">
              Save Draft
            </SubmitButton>
            {product && product.status !== 'archived' && (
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
          </div>
        )}
        {!lookNew && archiveError && (
          <p role="alert" className="font-body text-xs text-red-600">
            {archiveError}
          </p>
        )}
      </div>

      {/* ── The rail ── */}
      <aside className="hidden lg:sticky lg:top-6 lg:block look-new:block look-new:lg:top-24" aria-labelledby="rail-title" data-review-rail>
        <div className={cn('space-y-4 rounded-xl border border-charcoal/10 bg-white p-5', N_CARD)}>
          {lookNew ? (
            <>
              <div className="space-y-3">
                <h2 id="rail-title" className={legendCls}>
                  Before You Send for Review
                </h2>
                <p className={hintCls} data-left={left.length}>
                  {items.length - left.length} of {items.length} done.
                </p>
                <div className="h-2 overflow-hidden rounded-full bg-[#ECEBEF]" aria-hidden="true">
                  <div
                    className="h-full rounded-full bg-ink"
                    style={{ width: `${((items.length - left.length) / items.length) * 100}%` }}
                  />
                </div>
              </div>
              <ul>
                {items.map((i) => (
                  <li key={i.key} data-check={i.key} data-check-done={i.done ? 'true' : 'false'}>
                    <button
                      type="button"
                      onClick={() => goTo(i.target)}
                      className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 py-1 text-left font-subhead text-base text-ink hover:bg-[#ECEBEF] focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ground"
                    >
                      {i.done ? (
                        <CircleCheck className="size-5 shrink-0 text-ink" aria-hidden="true" />
                      ) : (
                        <Circle className="size-5 shrink-0 text-[#85838A]" aria-hidden="true" />
                      )}
                      <span className="min-w-0 flex-1">{i.label}</span>
                      <span className={cn('shrink-0 text-sm', i.done ? 'text-charcoal' : 'font-semibold text-ink')}>
                        {i.done ? 'Done' : 'Missing'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <div className="flex items-baseline justify-between gap-2">
                <h2 id="rail-title" className="font-subhead text-sm font-semibold text-brand-black">
                  Before You Send for Review
                </h2>
                <span className="shrink-0 font-subhead text-xs font-bold text-amber" data-left={left.length}>
                  {left.length === 0 ? 'Ready' : `${left.length} Left`}
                </span>
              </div>
              <ul className="space-y-1">
                {items.map((i) => (
                  <li key={i.key} data-check={i.key} data-check-done={i.done ? 'true' : 'false'}>
                    <button
                      type="button"
                      onClick={() => goTo(i.target)}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-charcoal/5"
                    >
                      {i.done ? <DoneDot small /> : <TodoDot small />}
                      <span
                        className={cn('font-body text-sm', i.done ? 'text-charcoal-soft line-through' : 'text-brand-black')}
                      >
                        {i.label}
                      </span>
                      <span className="sr-only">{i.done ? ', Done' : ', Still Needed'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="space-y-2 border-t border-charcoal/10 pt-4 look-new:space-y-3 look-new:border-[#E7E6EB]">
            <SubmitButton intent="review" pending={isPending} primary disabled={!productId} className="w-full justify-center">
              Send for Review
            </SubmitButton>
            <SubmitButton intent="draft" pending={isPending} className="w-full justify-center">
              Save Draft
            </SubmitButton>
            {lookNew && product && product.status !== 'archived' && (
              <button
                type="button"
                onClick={archive}
                disabled={archiving}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full font-subhead text-base font-semibold text-ink underline underline-offset-4 hover:bg-[#ECEBEF] focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ground disabled:opacity-60"
              >
                {archiving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                Archive
              </button>
            )}
            {lookNew && <FieldError text={archiveError ?? undefined} />}
          </div>
        </div>
      </aside>

      {/* ── The phone bar: the new look has the checklist and buttons at the end instead ── */}
      {!lookNew && (
        <div
          className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-charcoal/10 bg-white px-4 py-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] lg:hidden"
          data-review-bar
        >
          <button
            type="button"
            onClick={() => left[0] && goTo(left[0].target)}
            className="min-w-0 flex-1 truncate text-left font-subhead text-sm font-semibold text-brand-black"
          >
            {left.length === 0 ? 'Ready for Review' : `${left.length} Left Before Review`}
          </button>
          <SubmitButton intent="review" pending={isPending} primary disabled={!productId}>
            Send for Review
          </SubmitButton>
        </div>
      )}
    </form>
  )
}

function DoneDot({ small = false }: { small?: boolean }) {
  return (
    <span
      className={cn('grid shrink-0 place-items-center rounded-full bg-green-600 text-white', small ? 'size-5' : 'size-6')}
      aria-hidden="true"
    >
      <Check className={small ? 'size-3' : 'size-3.5'} strokeWidth={3} />
    </span>
  )
}

function TodoDot({ small = false }: { small?: boolean }) {
  return (
    <span
      className={cn('shrink-0 rounded-full border-2 border-charcoal/25', small ? 'size-5' : 'size-6')}
      aria-hidden="true"
    />
  )
}

function Section({
  id,
  title,
  done,
  open,
  onToggle,
  summary,
  children,
}: {
  id: string
  title: string
  /** No check at all for a section with nothing required, such as More Options. */
  done?: boolean
  open: boolean
  onToggle: () => void
  summary?: string
  children: ReactNode
}) {
  const lookNew = useLookNew()
  // The new look leaves every section open; only More Options folds (rule 28).
  if (lookNew && done !== undefined) {
    return (
      <section
        data-section={id}
        data-section-done={done ? 'true' : 'false'}
        aria-labelledby={`section-${id}-title`}
        className={cn('border bg-white', N_CARD)}
      >
        <h2 id={`section-${id}-title`} className={legendCls}>
          {title}
        </h2>
        <div id={`section-${id}`} tabIndex={-1} className="mt-4 space-y-5 outline-none">
          {children}
        </div>
      </section>
    )
  }
  return (
    <section
      data-section={id}
      data-section-done={done === undefined ? undefined : done ? 'true' : 'false'}
      className="rounded-xl border border-charcoal/10 bg-white look-new:rounded-2xl look-new:border-[#E7E6EB]"
    >
      <h2 className="m-0">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`section-${id}`}
          onClick={onToggle}
          data-testid={`section-toggle-${id}`}
          className="flex w-full items-center gap-3 px-5 py-4 text-left look-new:rounded-2xl look-new:md:px-6 look-new:focus-visible:outline-solid look-new:focus-visible:outline-2 look-new:focus-visible:outline-offset-2 look-new:focus-visible:outline-ground"
        >
          {done === undefined ? null : done ? <DoneDot /> : <TodoDot />}
          <span className="flex min-w-0 flex-1 items-baseline gap-3 look-new:flex-col look-new:gap-1">
            <span className={legendCls}>{title}</span>
            {done && <span className="sr-only">, Done</span>}
            {!open && summary && (
              <span className={cn('truncate font-body text-sm text-charcoal-soft', N_HINT, 'look-new:whitespace-normal')} aria-hidden="true">
                {summary}
              </span>
            )}
          </span>
          <ChevronDown
            className={cn('size-4 shrink-0 text-charcoal-faint transition-transform look-new:size-5 look-new:text-ink', open && 'rotate-180')}
            aria-hidden="true"
          />
        </button>
      </h2>
      <div id={`section-${id}`} hidden={!open} className="space-y-4 px-5 pb-5 look-new:space-y-5 look-new:md:px-6 look-new:md:pb-6">
        {children}
      </div>
    </section>
  )
}

function SubmitButton({
  intent,
  pending,
  primary = false,
  disabled = false,
  className,
  children,
}: {
  intent: 'draft' | 'review'
  pending: boolean
  primary?: boolean
  disabled?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <button
      type="submit"
      name="intent"
      value={intent}
      disabled={pending || disabled}
      className={cn(
        'inline-flex h-11 min-h-[44px] items-center gap-2 rounded-full px-6 font-subhead text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60',
        primary
          ? 'bg-brand-black text-white hover:bg-charcoal'
          : 'border border-charcoal/20 text-brand-black hover:bg-charcoal/5',
        primary ? N_PRIMARY : N_SECONDARY,
        className
      )}
    >
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  )
}

function SaveMessage({ state, onGo }: { state: ProductActionState; onGo: (t: FixTarget) => void }) {
  // The buttons can sit far from this message, so bring it into view (and
  // focus) each time a save comes back.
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
      <SaveMessageBody state={state} onGo={onGo} />
    </div>
  )
}

function SaveMessageBody({ state, onGo }: { state: NonNullable<ProductActionState>; onGo: (t: FixTarget) => void }) {
  const lookNew = useLookNew()
  if ('error' in state) {
    const fields = Object.entries(state.fieldErrors ?? {}).filter(([k, m]) => k !== 'form' && m)
    if (lookNew && fields.length > 0) {
      return (
        <ErrorSummary id="product-errors" errors={fields.map(([k, m]) => ({ id: errorFieldId(k), message: m as string }))} />
      )
    }
    return (
      <div role="alert" className={cn('rounded-lg border border-red-200 bg-red-50 px-4 py-3', N_PROBLEM)}>
        <p className="font-subhead text-sm text-red-700 look-new:text-base look-new:text-ink">{state.error}</p>
      </div>
    )
  }
  if (state.problems?.length) {
    return (
      <div role="status" className={cn('space-y-1 rounded-lg border border-amber-gold/40 bg-amber-gold/10 px-4 py-3', N_NOTE)}>
        <p className={cn('font-subhead text-sm font-semibold text-brand-black', N_LABEL)}>Saved. Before It Can Go for Review:</p>
        <ul className="list-disc pl-5 font-body text-sm text-charcoal look-new:text-base">
          {state.problems.map((p) => (
            <li key={p}>
              <button
                type="button"
                onClick={() => onGo(problemTarget(p))}
                className="text-left underline underline-offset-2 hover:text-brand-black look-new:min-h-11 look-new:text-ink"
              >
                {p}
              </button>
            </li>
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
    <div role="status" className={cn('rounded-lg border border-green-200 bg-green-50 px-4 py-3', N_NOTE)}>
      <p className="font-subhead text-sm text-green-800 look-new:text-base look-new:text-ink">{text}</p>
    </div>
  )
}
