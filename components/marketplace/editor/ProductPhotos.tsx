'use client'

// =============================================================================
// Product photos on the editor (tickets 222 and 355)
// =============================================================================
// Upload one photo at a time into a slot: Main Photo, Real Photo or Styled
// Image. The browser runs the same AI check as the server on the ORIGINAL file
// (compression drops the metadata it reads) and sends what it found as
// ai_hint. Then:
//   * fully AI-made on a physical product: refused here, with Find a Creative;
//   * AI-edited in Main or Real: "Move It to Styled Images?" Yes uploads it as
//     Styled, No uploads it held for a person;
//   * too small: refused; soft: Upload Anyway, as in MediaGrid (ticket 311).
// The list below arranges what is uploaded: order, slot, alt text, variant.
//
// Import auto-fill (2026-12-18): photos the Shopify import marked as the
// likely Main and Real show first as one card. The owner ticks each one that
// is real and moves them in one step; "Not Now" leaves them in Styled. Either
// way the save clears the marks, so the card shows once.
// =============================================================================

import { useRef, useState, useTransition, type ReactNode } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { ArrowDown, ArrowUp, Camera, ImagePlus, Loader2, Trash2, Upload, X } from 'lucide-react'

import { compressImage } from '@/components/dashboard/MediaGrid'
import { OptionalTag, RequiredTag } from '@/components/forms/Field'
import { cn } from '@/lib/utils'
import { useLookNew } from '@/components/signed-in/LookNew'
import { StatusPill } from '@/components/signed-in/kit/StatusPill'
import { FieldErrorText } from '@/components/signed-in/shop/FieldErrorText'
import {
  N_BODY,
  N_CHECK,
  N_CHOICE,
  N_HINT,
  N_INPUT,
  N_LABEL,
  N_NOTE,
  N_PRIMARY,
  N_SECONDARY,
} from '@/components/signed-in/shop/look'
import { FindACreative, type CreativeArea } from '@/components/dashboard/FindACreative'
import { QualityWarning } from '@/components/dashboard/QualityWarning'
import { deleteProductPhotoAction, saveProductPhotosAction } from '@/lib/actions/marketplace/productMedia'
import { provenanceRecord } from '@/lib/media/provenance'
import { photoQuality, type PhotoQuality } from '@/lib/media/photoQuality'
import { readImageSize } from '@/lib/media/readMediaSize'
import type { AiKind } from '@/lib/media/aiGenerators'
import {
  AI_NEEDS_SLOT_BODY,
  AI_NEEDS_SLOT_CODE,
  AI_NEEDS_SLOT_TITLE,
  AI_REJECTED_CODE,
  AI_REJECTED_ERROR,
  PHOTO_SET_HINT,
  PRODUCT_PHOTOS_MAX,
  PRODUCT_PHOTO_SLOTS,
  PRODUCT_STYLED_MAX,
  REAL_PHOTO_CONFIRM_LABEL,
  SLOT_LABELS,
  isRealSlot,
  photoGateProblems,
  type ProductPhotoSlot,
} from '@/lib/marketplace/photoPolicy'

export interface EditorPhoto {
  id: string
  url: string
  kind: ProductPhotoSlot
  review_status: 'ok' | 'held'
  alt: string
  variant_id: string | null
  confirmed: boolean
  ai: AiKind | null
  /** Import auto-fill: where the import thinks this Styled photo belongs. */
  suggested?: 'main' | 'real' | null
}

export interface EditorPhotoVariant {
  id: string
  label: string
  is_active: boolean
  looks_different: boolean
}

const inputCls = cn(
  'w-full h-9 rounded-lg border border-charcoal/20 bg-white px-2 font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold',
  N_INPUT
)
const hintCls = cn('font-body text-xs text-charcoal-faint', N_HINT)
const smallLabelCls = cn('block font-subhead text-xs font-semibold text-brand-black', N_LABEL)
const checkCls = cn('mt-0.5 size-4 accent-amber-gold', N_CHECK, 'look-new:mt-0')
const iconBtn = cn(
  'rounded p-1.5 text-charcoal-soft hover:bg-charcoal/5 disabled:opacity-30',
  'look-new:grid look-new:size-11 look-new:place-items-center look-new:rounded-full look-new:p-0 look-new:text-ink look-new:hover:bg-[#ECEBEF] look-new:focus-visible:outline-solid look-new:focus-visible:outline-2 look-new:focus-visible:outline-offset-2 look-new:focus-visible:outline-ground'
)

/** What the photo shows. In the new look a photo with no alt text says what it is (rule 24). */
const photoWords = (p: EditorPhoto, lookNew: boolean) => p.alt || (lookNew ? `${SLOT_LABELS[p.kind]}, No Alt Text Yet` : '')

/** Main first, then the order the seller set. */
function ordered(photos: EditorPhoto[]): EditorPhoto[] {
  return [...photos.filter((p) => p.kind === 'main'), ...photos.filter((p) => p.kind !== 'main')]
}

function nextSlot(photos: EditorPhoto[], physical: boolean): ProductPhotoSlot {
  if (!photos.some((p) => p.kind === 'main')) return 'main'
  if (physical && photos.filter((p) => isRealSlot(p.kind)).length < 2) return 'real'
  return physical ? 'styled' : 'real'
}

export function ProductPhotos({
  productId,
  productKind,
  photos: initial,
  variants,
  creativeArea,
  hideTitle = false,
}: {
  productId: string
  productKind: 'physical' | 'digital'
  photos: EditorPhoto[]
  variants: EditorPhotoVariant[]
  creativeArea: CreativeArea
  /** Redesign B: the editor's Photos section already shows the title. */
  hideTitle?: boolean
}) {
  const router = useRouter()
  const lookNew = useLookNew()
  const physical = productKind === 'physical'
  const [photos, setPhotos] = useState<EditorPhoto[]>(() => ordered(initial))
  const [dirty, setDirty] = useState(false)
  const [saving, startSave] = useTransition()
  const [listError, setListError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  // Keep the list in step with the server after an upload or delete, unless
  // the seller has unsaved changes.
  const [lastInitial, setLastInitial] = useState(initial)
  if (initial !== lastInitial) {
    setLastInitial(initial)
    if (!dirty) setPhotos(ordered(initial))
  }

  function change(next: EditorPhoto[]) {
    setPhotos(ordered(next))
    setDirty(true)
    setSaved(false)
    setListError(null)
  }

  function move(i: number, by: -1 | 1) {
    const j = i + by
    if (j < 0 || j >= photos.length) return
    if (photos[i]!.kind === 'main' || photos[j]!.kind === 'main') return
    const next = [...photos]
    ;[next[i], next[j]] = [next[j]!, next[i]!]
    change(next)
  }

  function setKind(id: string, kind: ProductPhotoSlot) {
    // A new Main pushes the old one back to Real.
    change(
      photos.map((p) =>
        p.id === id ? { ...p, kind } : kind === 'main' && p.kind === 'main' ? { ...p, kind: 'real' as const } : p
      )
    )
  }

  function save() {
    startSave(async () => {
      const result = await saveProductPhotosAction(
        productId,
        photos.map((p) => ({ id: p.id, kind: p.kind, alt: p.alt.trim() || null, variant_id: p.variant_id, confirmed: p.confirmed }))
      )
      if ('error' in result) {
        setListError(result.error)
        return
      }
      setDirty(false)
      setSaved(true)
      router.refresh()
    })
  }

  function remove(id: string) {
    startSave(async () => {
      const result = await deleteProductPhotoAction(id)
      if ('error' in result) {
        setListError(result.error)
        return
      }
      setPhotos((prev) => prev.filter((p) => p.id !== id))
      router.refresh()
    })
  }

  const gate = physical
    ? photoGateProblems(
        photos.map((p) => ({
          kind: p.kind,
          review_status: p.review_status,
          real_confirmed_at: p.confirmed ? 'yes' : null,
          variant_id: p.variant_id,
        })),
        variants
      )
    : []
  const variantChoices = variants.filter((v) => v.is_active)
  const full = photos.length >= PRODUCT_PHOTOS_MAX

  const suggestedPhotos = physical
    ? [...photos.filter((p) => p.suggested === 'main'), ...photos.filter((p) => p.suggested === 'real')].filter(
        (p) => p.kind === 'styled' && p.review_status === 'ok' && p.ai === null
      )
    : []
  const showSuggestion = suggestedPhotos.length > 0 && !photos.some((p) => p.kind === 'main' && p.confirmed)

  /** Moves the ticked suggestions into Main and Real and saves; none ticked just clears the card. */
  function applySuggestion(ticked: Set<string>) {
    const picks = suggestedPhotos.filter((p) => ticked.has(p.id))
    const mainPick = picks.find((p) => p.suggested === 'main') ?? picks[0]
    const next = photos.map((p): EditorPhoto => {
      const base = { ...p, suggested: null }
      if (!ticked.has(p.id)) {
        // An unticked Main gives way to the new one.
        return mainPick && p.kind === 'main' ? { ...base, kind: p.confirmed ? 'real' : 'styled' } : base
      }
      return { ...base, kind: p.id === mainPick?.id ? 'main' : 'real', confirmed: true }
    })
    startSave(async () => {
      const result = await saveProductPhotosAction(
        productId,
        ordered(next).map((p) => ({ id: p.id, kind: p.kind, alt: p.alt.trim() || null, variant_id: p.variant_id, confirmed: p.confirmed }))
      )
      if ('error' in result) {
        setListError(result.error)
        return
      }
      setPhotos(ordered(next))
      setDirty(false)
      setSaved(picks.length > 0)
      setListError(null)
      router.refresh()
    })
  }

  return (
    <section className="space-y-4" aria-labelledby="photos-title">
      <div>
        <h2 id="photos-title" className={hideTitle ? 'sr-only' : 'font-subhead text-base font-semibold text-brand-black'}>
          Photos
        </h2>
        <p className={hintCls}>
          {physical ? PHOTO_SET_HINT : `Up to ${PRODUCT_PHOTOS_MAX} images. A Main image is shown first.`}
        </p>
      </div>

      {showSuggestion && <SuggestedPhotos photos={suggestedPhotos} saving={saving} onApply={applySuggestion} />}

      {photos.length > 0 && (
        <ol className="space-y-3 look-new:@container">
          {photos.map((p, i) => {
            const needsTick = physical && isRealSlot(p.kind) && !p.confirmed
            return (
              <li
                key={p.id}
                className="grid grid-cols-[6rem_1fr] gap-3 rounded-lg border border-charcoal/10 p-3 look-new:grid-cols-1 look-new:gap-4 look-new:rounded-xl look-new:border-[#E7E6EB] look-new:p-4 look-new:@md:grid-cols-[156px_minmax(0,1fr)]"
                data-photo-kind={p.kind}
                data-photo-status={p.review_status}
              >
                <div className="relative size-24 overflow-hidden rounded-md bg-[#f5f5f7] look-new:size-[156px] look-new:rounded-xl look-new:bg-[#ECEBEF]">
                  <Image src={p.url} alt={photoWords(p, lookNew)} fill sizes={lookNew ? '156px' : '96px'} className="object-cover" />
                </div>
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2 look-new:items-end">
                    {lookNew && (
                      <label htmlFor={`photo-${p.id}-slot`} className={cn(smallLabelCls, 'w-full')}>
                        Shown As
                      </label>
                    )}
                    <select
                      id={lookNew ? `photo-${p.id}-slot` : undefined}
                      aria-label={lookNew ? undefined : 'Slot'}
                      value={p.kind}
                      onChange={(e) => setKind(p.id, e.target.value as ProductPhotoSlot)}
                      className={cn(inputCls, 'w-40')}
                    >
                      {PRODUCT_PHOTO_SLOTS.map((s) => (
                        <option key={s} value={s} disabled={physical && p.ai !== null && isRealSlot(s) && !isRealSlot(p.kind)}>
                          {SLOT_LABELS[s]}
                        </option>
                      ))}
                    </select>
                    {p.review_status === 'held' && lookNew && (
                      <StatusPill status="held" kind="waiting" label="Hidden Until a Person Looks at It" />
                    )}
                    {p.review_status === 'held' && !lookNew && (
                      <span className="rounded-full bg-amber-gold/20 px-2 py-0.5 font-subhead text-xs text-brand-black">
                        Hidden Until a Person Looks at It
                      </span>
                    )}
                    <div className="ml-auto flex items-center gap-1 look-new:max-sm:ml-0">
                      <button
                        type="button"
                        onClick={() => move(i, -1)}
                        disabled={p.kind === 'main' || i === 0 || photos[i - 1]?.kind === 'main'}
                        aria-label={lookNew ? `Move Up, Photo ${i + 1}` : 'Move Up'}
                        className={iconBtn}
                      >
                        <ArrowUp className="size-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => move(i, 1)}
                        disabled={p.kind === 'main' || i === photos.length - 1}
                        aria-label={lookNew ? `Move Down, Photo ${i + 1}` : 'Move Down'}
                        className={iconBtn}
                      >
                        <ArrowDown className="size-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(p.id)}
                        disabled={saving}
                        aria-label={lookNew ? `Remove, Photo ${i + 1}` : 'Remove Photo'}
                        className={cn(
                          iconBtn,
                          'hover:bg-red-50 hover:text-red-700 look-new:hover:bg-[#F7E4E4] look-new:hover:text-[#9E2A2A]'
                        )}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  {needsTick && (
                    <label className={cn('flex items-start gap-2', N_CHOICE, 'look-new:items-center')}>
                      <input
                        type="checkbox"
                        className={checkCls}
                        checked={p.confirmed}
                        onChange={(e) => change(photos.map((x) => (x.id === p.id ? { ...x, confirmed: e.target.checked } : x)))}
                      />
                      <span className={cn('font-body text-xs text-charcoal', N_BODY)}>{REAL_PHOTO_CONFIRM_LABEL}</span>
                    </label>
                  )}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 look-new:gap-4 look-new:@max-xl:grid-cols-1">
                    {/* One column wraps each new-look field, so its label sits over it. */}
                    <Labelled on={lookNew} id={`photo-${p.id}-alt`} label="Alt Text" hint="What the photo shows." optional>
                    <input
                      id={lookNew ? `photo-${p.id}-alt` : undefined}
                      aria-label={lookNew ? undefined : 'Alt Text'}
                      aria-describedby={lookNew ? `photo-${p.id}-alt-hint` : undefined}
                      placeholder={lookNew ? undefined : 'Alt text: what the photo shows'}
                      maxLength={200}
                      value={p.alt}
                      onChange={(e) => change(photos.map((x) => (x.id === p.id ? { ...x, alt: e.target.value } : x)))}
                      className={inputCls}
                    />
                    </Labelled>
                    {variantChoices.length > 1 && (
                      <Labelled on={lookNew} id={`photo-${p.id}-variant`} label="Variant" hint="The one in this photo." optional>
                      <select
                        id={lookNew ? `photo-${p.id}-variant` : undefined}
                        aria-label={lookNew ? undefined : 'Variant'}
                        aria-describedby={lookNew ? `photo-${p.id}-variant-hint` : undefined}
                        value={p.variant_id ?? ''}
                        onChange={(e) =>
                          change(photos.map((x) => (x.id === p.id ? { ...x, variant_id: e.target.value || null } : x)))
                        }
                        className={inputCls}
                      >
                        <option value="">Any Variant</option>
                        {variantChoices.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                      </Labelled>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      )}

      {(dirty || listError || saved) && (
        <div className="flex flex-wrap items-center gap-3">
          {dirty && (
            <button
              type="button"
              onClick={save}
              disabled={saving}
              className={cn('inline-flex h-10 items-center gap-2 rounded-full bg-brand-black px-5 font-subhead text-sm font-bold text-white hover:bg-charcoal disabled:opacity-60', N_PRIMARY)}
            >
              {saving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              Save Photos
            </button>
          )}
          {saved && !dirty && <p role={lookNew ? 'status' : undefined} className="font-body text-sm text-green-800 look-new:text-base look-new:text-ink">Photos Saved.</p>}
          <FieldErrorText text={listError ?? undefined} className="text-sm" />
        </div>
      )}

      {physical && gate.length > 0 && (
        <ul className="list-disc pl-5 font-body text-xs text-charcoal-soft look-new:text-base look-new:text-charcoal" aria-label="Still Needed">
          {gate.map((g) => (
            <li key={g}>{g}</li>
          ))}
        </ul>
      )}

      {full ? (
        <p className={hintCls}>
          {PRODUCT_PHOTOS_MAX} photos added. Remove one to add another.
        </p>
      ) : (
        <PhotoUpload
          key={photos.length}
          productId={productId}
          physical={physical}
          defaultSlot={nextSlot(photos, physical)}
          styledFull={photos.filter((p) => p.kind === 'styled').length >= PRODUCT_STYLED_MAX}
          variants={variantChoices}
          creativeArea={creativeArea}
          onUploaded={() => router.refresh()}
        />
      )}
    </section>
  )
}

/** The new look puts a label and a hint over a list field. Today's field has neither. */
function Labelled({
  on,
  id,
  label,
  hint,
  optional,
  children,
}: {
  on: boolean
  id: string
  label: string
  hint: string
  optional?: boolean
  children: ReactNode
}) {
  if (!on) return children
  return (
    <div className="space-y-1">
      <label htmlFor={id} className={smallLabelCls}>
        {label}
        {optional && <OptionalTag />}
      </label>
      <p id={`${id}-hint`} className={hintCls}>
        {hint}
      </p>
      {children}
    </div>
  )
}

function SuggestedPhotos({
  photos,
  saving,
  onApply,
}: {
  photos: EditorPhoto[]
  saving: boolean
  onApply: (ticked: Set<string>) => void
}) {
  const lookNew = useLookNew()
  const [ticked, setTicked] = useState<Set<string>>(() => new Set())
  const [pressed, setPressed] = useState<'move' | 'later' | null>(null)
  const mainId = (photos.find((p) => p.suggested === 'main') ?? photos[0])?.id
  return (
    <div
      className={cn('space-y-3 rounded-xl border border-amber-gold/50 bg-amber-gold/5 p-4', N_NOTE)}
      data-testid="photo-suggestion"
      role="group"
      aria-labelledby="photo-suggestion-title"
    >
      <div>
        <h3 id="photo-suggestion-title" className={cn('font-subhead text-sm font-semibold text-brand-black', N_LABEL)}>
          These Look Like Your Real Item
        </h3>
        <p className={cn('font-body text-xs text-charcoal-soft', N_BODY)}>
          From your import. Check each photo that is real, then move them in one step.
        </p>
      </div>
      <ul className="space-y-2">
        {photos.map((p) => {
          const asMain = p.id === mainId
          return (
            <li key={p.id} className="grid grid-cols-[4rem_1fr] items-start gap-3" data-suggested-slot={asMain ? 'main' : 'real'}>
              <div className="relative size-16 overflow-hidden rounded-md bg-[#f5f5f7]">
                <Image src={p.url} alt={photoWords(p, lookNew)} fill sizes="64px" className="object-cover" />
              </div>
              <div className="space-y-1">
                <p className={cn('font-subhead text-xs font-semibold text-brand-black', N_LABEL)}>{asMain ? SLOT_LABELS.main : SLOT_LABELS.real}</p>
                <label className={cn('flex items-start gap-2', N_CHOICE, 'look-new:items-center')}>
                  <input
                    type="checkbox"
                    className={checkCls}
                    checked={ticked.has(p.id)}
                    onChange={(e) => {
                      const next = new Set(ticked)
                      if (e.target.checked) next.add(p.id)
                      else next.delete(p.id)
                      setTicked(next)
                    }}
                  />
                  <span className={cn('font-body text-xs text-charcoal', N_BODY)}>{REAL_PHOTO_CONFIRM_LABEL}</span>
                </label>
              </div>
            </li>
          )
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={saving || ticked.size === 0}
          onClick={() => {
            setPressed('move')
            onApply(ticked)
          }}
          className={cn('inline-flex h-10 items-center gap-2 rounded-full bg-brand-black px-5 font-subhead text-sm font-bold text-white hover:bg-charcoal disabled:opacity-50', N_PRIMARY)}
        >
          {saving && pressed === 'move' && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          Move to Main and Real
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => {
            setPressed('later')
            onApply(new Set())
          }}
          className={cn('inline-flex h-10 items-center gap-2 rounded-full px-4 font-subhead text-sm text-charcoal-soft hover:bg-charcoal/5 disabled:opacity-50', N_SECONDARY)}
        >
          {saving && pressed === 'later' && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          Not Now
        </button>
      </div>
    </div>
  )
}

type Ask = null | 'move_to_styled' | 'soft'

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']

function PhotoUpload({
  productId,
  physical,
  defaultSlot,
  styledFull,
  variants,
  creativeArea,
  onUploaded,
}: {
  productId: string
  physical: boolean
  defaultSlot: ProductPhotoSlot
  styledFull: boolean
  variants: EditorPhotoVariant[]
  creativeArea: CreativeArea
  onUploaded: () => void
}) {
  const lookNew = useLookNew()
  const inputRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [slot, setSlot] = useState<ProductPhotoSlot>(defaultSlot)
  const [confirmed, setConfirmed] = useState(false)
  const [variantId, setVariantId] = useState('')
  const [alt, setAlt] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [aiHint, setAiHint] = useState<AiKind | null>(null)
  const [quality, setQuality] = useState<PhotoQuality | null>(null)
  const [ask, setAsk] = useState<Ask>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showCreative, setShowCreative] = useState(false)

  const realSlot = physical && isRealSlot(slot)

  function reset() {
    setFile(null)
    setPreview(null)
    setAiHint(null)
    setQuality(null)
    setAsk(null)
    if (inputRef.current) inputRef.current.value = ''
    if (cameraRef.current) cameraRef.current.value = ''
  }

  async function pick(picked: File | undefined) {
    setError(null)
    setShowCreative(false)
    setAsk(null)
    if (!picked) return reset()
    if (!PHOTO_TYPES.includes(picked.type)) {
      reset()
      setError('Use a JPEG, PNG or WebP photo.')
      return
    }

    const size = await readImageSize(picked)
    const q = size ? photoQuality(size.width, size.height, 'gallery') : null
    if (q?.level === 'too_small') {
      reset()
      setError(q.tip ?? q.label)
      setShowCreative(true)
      return
    }
    let kind: AiKind | null = null
    try {
      kind = provenanceRecord(new Uint8Array(await picked.arrayBuffer())).kind
    } catch {
      kind = null
    }
    if (physical && kind === 'generated') {
      reset()
      setError(AI_REJECTED_ERROR)
      setShowCreative(true)
      return
    }
    setAiHint(kind)
    setQuality(q)
    setPreview(URL.createObjectURL(picked))
    setFile(await compressImage(picked))
    if (q?.level === 'soft') setAsk('soft')
    else if (realSlot && kind === 'edited') setAsk('move_to_styled')
  }

  async function upload(opts: { asSlot?: ProductPhotoSlot; hold?: boolean } = {}) {
    if (!file || busy) return
    const useSlot = opts.asSlot ?? slot
    if (physical && isRealSlot(useSlot) && !confirmed) {
      setError('Tick the box to say this is a real photo of this item.')
      return
    }
    setBusy(true)
    setError(null)
    const fd = new FormData()
    fd.append('file', file, file.name)
    fd.append('bucket', 'listing-media')
    fd.append('entity_id', productId)
    fd.append('media_role', 'product')
    fd.append('slot', useSlot)
    if (physical && isRealSlot(useSlot) && confirmed) fd.append('confirm_real', '1')
    if (aiHint) fd.append('ai_hint', aiHint)
    if (opts.hold) fd.append('hold', '1')
    if (variantId) fd.append('variant_id', variantId)
    if (alt.trim()) fd.append('alt', alt.trim())
    try {
      const res = await fetch('/api/upload', { method: 'POST', body: fd })
      const data = (await res.json()) as { error?: string; code?: string }
      if (res.status === 422 && data.code === AI_NEEDS_SLOT_CODE) {
        // The server found what the browser missed. Ask the same question.
        setAiHint('edited')
        setAsk('move_to_styled')
      } else if (res.status === 422 && data.code === AI_REJECTED_CODE) {
        reset()
        setError(data.error ?? AI_REJECTED_ERROR)
        setShowCreative(true)
      } else if (!res.ok) {
        setError(data.error ?? 'Upload failed. Please try again.')
      } else {
        reset()
        setAlt('')
        setConfirmed(false)
        onUploaded()
      }
    } catch {
      setError('Upload failed. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  const needsTick = realSlot && Boolean(file) && !confirmed

  return (
    <div className="space-y-4 rounded-xl border border-charcoal/10 bg-white p-4 look-new:border-[#E7E6EB]" data-photo-upload="">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="photo-slot" className={smallLabelCls}>
            Add As
          </label>
          <select
            id="photo-slot"
            value={slot}
            onChange={(e) => {
              setSlot(e.target.value as ProductPhotoSlot)
              setAsk(null)
            }}
            className={inputCls}
          >
            {PRODUCT_PHOTO_SLOTS.map((s) => (
              <option key={s} value={s} disabled={s === 'styled' && styledFull}>
                {SLOT_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
        {variants.length > 1 && (
          <div className="space-y-1">
            <label htmlFor="photo-variant" className={smallLabelCls}>
              Variant
              <OptionalTag />
            </label>
            <select id="photo-variant" value={variantId} onChange={(e) => setVariantId(e.target.value)} className={inputCls}>
              <option value="">Any Variant</option>
              {variants.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Always mounted, so Choose Another can open the picker right after a reset. */}
      <input
        ref={inputRef}
        id="photo-file"
        type="file"
        accept={PHOTO_TYPES.join(',')}
        onChange={(e) => void pick(e.target.files?.[0])}
        className="peer sr-only"
        aria-label="Choose a Photo"
      />
      <input
        ref={cameraRef}
        id="photo-camera"
        type="file"
        accept={PHOTO_TYPES.join(',')}
        capture="environment"
        onChange={(e) => void pick(e.target.files?.[0])}
        className="sr-only"
        aria-label="Take a Photo"
      />
      {preview ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-amber-gold/60 bg-amber-gold/5 p-4 sm:flex-row sm:items-start look-new:border look-new:border-[#E7E6EB] look-new:bg-[#ECEBEF]">
          <span className="relative block size-40 shrink-0 overflow-hidden rounded-lg bg-[#f5f5f7]">
            {/* eslint-disable-next-line @next/next/no-img-element -- a local blob preview */}
            <img src={preview} alt="" className="size-full object-cover" />
          </span>
          <div className="space-y-2 text-center sm:text-left">
            <p className={cn('font-subhead text-sm font-semibold text-brand-black', N_LABEL)}>Photo Ready to Upload</p>
            <p className={cn('font-body text-xs text-charcoal-soft', N_HINT, 'look-new:break-all')}>{file?.name}</p>
            <button
              type="button"
              onClick={reset}
              disabled={busy}
              className={cn('inline-flex h-9 items-center gap-1.5 rounded-full border border-charcoal/20 bg-white px-4 font-subhead text-sm font-semibold text-brand-black hover:bg-charcoal/5 disabled:opacity-50', N_SECONDARY)}
            >
              <X className="size-4" aria-hidden="true" />
              Remove
            </button>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            void pick(e.dataTransfer.files?.[0])
          }}
          className={cn(
            'flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors',
            'peer-focus-visible:border-brand-black',
            dragging
              ? 'border-amber-gold bg-amber-gold/10 look-new:border-ink look-new:bg-[#ECEBEF]'
              : 'border-charcoal/25 bg-[#fafafa] look-new:border-[#85838A] look-new:bg-white',
            'look-new:border look-new:peer-focus-visible:border-2 look-new:peer-focus-visible:border-ink'
          )}
        >
          <ImagePlus className="size-10 text-amber look-new:size-8 look-new:text-ink" aria-hidden="true" />
          <div className="flex flex-wrap justify-center gap-2">
            <label
              htmlFor="photo-file"
              className={cn('inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-amber-gold px-6 font-subhead text-sm font-bold text-brand-black hover:bg-light-gold', N_SECONDARY)}
            >
              <Upload className="size-4" aria-hidden="true" />
              Choose a Photo
            </label>
            <label
              htmlFor="photo-camera"
              className={cn('hidden min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-charcoal/20 bg-white px-5 font-subhead text-sm font-semibold text-brand-black pointer-coarse:inline-flex', N_SECONDARY)}
            >
              <Camera className="size-4" aria-hidden="true" />
              Take a Photo
            </label>
          </div>
          <p className={cn('font-body text-xs text-charcoal-soft', N_HINT)}>Or drag it here. JPEG, PNG or WebP.</p>
        </div>
      )}

      <div className="space-y-1">
        <label htmlFor="photo-alt" className={smallLabelCls}>
          Alt Text
          <OptionalTag />
        </label>
        {lookNew && (
          <p id="photo-alt-hint" className={hintCls}>
            What the photo shows.
          </p>
        )}
        <input
          id="photo-alt"
          aria-describedby={lookNew ? 'photo-alt-hint' : undefined}
          value={alt}
          maxLength={200}
          onChange={(e) => setAlt(e.target.value)}
          placeholder={lookNew ? undefined : 'What the photo shows'}
          className={inputCls}
        />
      </div>

      {realSlot && (
        <div className="space-y-1">
          <label
            className={cn(
              'flex items-start gap-2 rounded-lg p-2',
              needsTick ? 'bg-amber-gold/15 ring-1 ring-amber-gold look-new:bg-[#ECEBEF] look-new:ring-ink' : '',
              N_CHOICE,
              'look-new:items-center look-new:rounded-xl'
            )}
          >
            <input
              type="checkbox"
              className={checkCls}
              checked={confirmed}
              aria-describedby={needsTick ? 'photo-tick-note' : undefined}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            <span className={cn('font-body text-xs text-charcoal', N_BODY)}>
              {REAL_PHOTO_CONFIRM_LABEL}
              <RequiredTag />
            </span>
          </label>
          {needsTick && (
            <p id="photo-tick-note" className="pl-2 font-body text-xs font-semibold text-amber look-new:text-sm look-new:text-ink">
              Tick this box, then upload.
            </p>
          )}
        </div>
      )}

      {ask === null && (
        <button
          type="button"
          onClick={() => void upload()}
          disabled={busy || !file}
          className={cn('inline-flex h-11 min-h-[44px] items-center gap-2 rounded-full bg-brand-black px-6 font-subhead text-sm font-bold text-white hover:bg-charcoal disabled:cursor-not-allowed disabled:opacity-40', N_SECONDARY)}
        >
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Upload className="size-4" aria-hidden="true" />}
          Upload Photo
        </button>
      )}

      {ask === 'soft' && quality && (
        <QualityWarning
          title={quality.label}
          busy={busy}
          creativeArea={creativeArea}
          onAnyway={() => {
            if (realSlot && aiHint === 'edited') setAsk('move_to_styled')
            else {
              setAsk(null)
              void upload()
            }
          }}
          onAnother={() => {
            reset()
            inputRef.current?.click()
          }}
        >
          {quality.tip}
        </QualityWarning>
      )}

      {ask === 'move_to_styled' && (
        <div
          role="alertdialog"
          aria-labelledby="move-styled-title"
          aria-describedby="move-styled-body"
          className={cn('space-y-2 rounded-lg border border-amber-gold/40 bg-amber-gold/10 px-3 py-3', N_NOTE)}
          data-move-to-styled=""
        >
          <p id="move-styled-title" className={cn('font-subhead text-sm font-semibold text-brand-black', N_LABEL)}>
            {AI_NEEDS_SLOT_TITLE}
          </p>
          <p id="move-styled-body" className={cn('font-body text-xs text-charcoal-soft', N_BODY)}>
            {AI_NEEDS_SLOT_BODY}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || styledFull}
              onClick={() => void upload({ asSlot: 'styled' })}
              className={cn('inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-gold px-3 font-subhead text-sm font-bold text-brand-black hover:bg-light-gold disabled:opacity-50', N_PRIMARY)}
            >
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              Yes, Move to Styled
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void upload({ hold: true })}
              className={cn('h-9 rounded-lg border border-charcoal/20 px-3 font-subhead text-sm font-semibold text-charcoal hover:bg-charcoal/5 disabled:opacity-50', N_SECONDARY)}
            >
              No, It Is a Real Photo
            </button>
          </div>
        </div>
      )}

      <FieldErrorText text={error ?? undefined} className="text-sm" />
      {showCreative && <FindACreative citySlug={creativeArea.citySlug} near={creativeArea.near} />}
    </div>
  )
}
