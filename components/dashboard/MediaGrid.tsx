'use client'

import { useActionState, useState, useRef } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { useRouter } from 'next/navigation'
import {
  Loader2,
  Trash2,
  Upload,
  CheckCircle,
  AlertCircle,
  Pencil,
  X,
  ImagePlus,
  Star,
  EyeOff,
} from 'lucide-react'
import { deleteMediaAction } from '@/lib/actions/dashboard/deleteMedia'
import { updateMediaAltTextAction } from '@/lib/actions/dashboard/updateMediaAltText'
import { BannerCropDialog, BannerPanel, type BannerSource } from '@/components/dashboard/BannerEditor'
import { LogoPanel } from '@/components/dashboard/LogoPanel'
import { PageLookPanel, type PageLookProp } from '@/components/dashboard/PageLookPanel'
import {
  PhotoAlbumField,
  PhotoAlbumsPanel,
  type AlbumsProp,
} from '@/components/dashboard/PhotoAlbumControls'
import { FindACreative, type CreativeNear } from '@/components/dashboard/FindACreative'
import { QualityWarning } from '@/components/dashboard/QualityWarning'
import { checkProvenance } from '@/lib/media/provenance'
import {
  AI_NEEDS_PURPOSE_CODE,
  CONFIRM_REAL_LABEL,
  FLYERS_ALBUM,
  REAL_PHOTOS_GUIDELINE_HREF,
  EVENT_FLYER_LABEL,
  EVENT_REAL_LABEL,
} from '@/lib/media/realPhotos'
import { PHOTO_TIPS, photoQuality, type PhotoQuality } from '@/lib/media/photoQuality'
import { readImageSize } from '@/lib/media/readMediaSize'

interface MediaItem {
  id: string
  file_path: string
  file_type: string
  alt_text: string | null
  display_order: number | null
}

interface Props {
  media: MediaItem[]
  supabaseStorageUrl: string
  listingId: string
  /** `listings.cover_image_path` — the file path of the photo currently used as the cover. */
  coverImagePath: string | null
  /** Photos the public page leaves out after a move to a lower plan (ticket 105). */
  hiddenIds?: ReadonlySet<string>
  /**
   * The logo editor (ticket 185). Business-shaped pages pass it; events and
   * jobs, which show no logo, leave it out.
   */
  logo?: { url: string | null; creator: boolean; claimed: boolean }
  /**
   * Photo albums (ticket 193). Business-shaped pages pass it once the album
   * column exists; left out, the grid shows no album controls.
   */
  albums?: AlbumsProp
  /**
   * What the page still needs for the full (chapters) layout, from
   * `chaptersMissing` (ticket 233). Left out when the type or plan can't get it.
   */
  fullPageMissing?: string[]
  /**
   * The Page Look picker beside the banner (ticket 325). Pages that get the
   * full page pass it; left out, no picker.
   */
  pageLook?: PageLookProp
  /**
   * The page's type gets the full layout but its plan doesn't (ticket 239:
   * Starter and up). Shows one line pointing at Upgrade instead.
   */
  fullPageUpsell?: boolean
  /** The page's city, so Find a Creative links stay local (ticket 300). */
  citySlug?: string | null
  /**
   * The plan's gallery photo limit (`photoLimit`), for the "N of M Photos
   * Used" line (ticket 311). Left out, or null for no limit, shows no line.
   */
  photoLimit?: number | null
  /** The page's map point: Find a Creative looks within 25 miles of it (ticket 312). */
  near?: CreativeNear | null
  /** An event's photos (ticket 453): its own words, and a grid that fits its narrower editor. */
  forEvent?: boolean
}

/** "a, b and c" */
function listWords(items: string[]): string {
  return items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : (items[0] ?? '')
}

function AltTextForm({ item }: { item: MediaItem }) {
  const [editing, setEditing] = useState(false)
  const [state, formAction, isPending] = useActionState(updateMediaAltTextAction, null)

  if (!editing) {
    return (
      <div className="flex items-center gap-1 min-w-0">
        <p className="font-body text-xs text-charcoal-soft truncate flex-1">
          {item.alt_text || <span className="italic">No alt text</span>}
        </p>
        <button
          type="button"
          onClick={() => setEditing(true)}
          aria-label="Edit alt text"
          className="shrink-0 text-charcoal-faint hover:text-charcoal-soft transition-colors look-new:inline-flex look-new:size-11 look-new:items-center look-new:justify-center look-new:-mt-3 look-new:-mb-1 look-new:-mr-3"
        >
          <Pencil className="size-3" aria-hidden="true" />
        </button>
      </div>
    )
  }

  return (
    <form action={formAction} className="space-y-1">
      <input type="hidden" name="media_id" value={item.id} />
      <div className="flex items-center gap-1">
        <input
          name="alt_text"
          type="text"
          defaultValue={item.alt_text ?? ''}
          maxLength={200}
          placeholder="Describe this image…"
          aria-label="Alt text"
          className="flex-1 min-w-0 px-2 py-1 rounded border border-charcoal/20 font-body text-xs text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-1 focus:ring-amber-gold/40 look-new:min-h-11"
        />
        <button
          type="submit"
          disabled={isPending}
          aria-label="Save alt text"
          className="shrink-0 inline-flex items-center justify-center size-6 rounded text-green-600 hover:bg-green-50 disabled:opacity-50 transition-colors"
        >
          {isPending ? (
            <Loader2 className="size-3 animate-spin" aria-hidden="true" />
          ) : (
            <CheckCircle className="size-3" aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          aria-label="Cancel"
          className="shrink-0 inline-flex items-center justify-center size-6 rounded text-charcoal-faint hover:bg-charcoal/5 transition-colors"
        >
          <X className="size-3" aria-hidden="true" />
        </button>
      </div>
      {state && 'error' in state && (
        <p role="alert" className="font-body text-xs text-red-600">
          {state.error}
        </p>
      )}
    </form>
  )
}

function MediaCard({
  item,
  supabaseStorageUrl,
  isCover,
  hidden,
  onUseAsBanner,
  listingId,
  albums,
}: {
  item: MediaItem
  supabaseStorageUrl: string
  isCover: boolean
  hidden: boolean
  onUseAsBanner: (source: BannerSource) => void
  listingId: string
  albums?: AlbumsProp
}) {
  const [deleteState, deleteAction, isDeleting] = useActionState(deleteMediaAction, null)
  const imageUrl = `${supabaseStorageUrl}/listing-media/${item.file_path}`

  return (
    <li
      className={`rounded-lg border bg-white overflow-hidden ${
        isCover ? 'border-amber-gold ring-1 ring-amber-gold/40 look-new:border-[#85838A] look-new:ring-0' : 'border-charcoal/10'
      }`}
    >
      <div className="relative aspect-square bg-charcoal/5">
        <Image
          src={imageUrl}
          alt={item.alt_text ?? 'Business photo'}
          fill
          className="object-cover"
          sizes="(max-width: 768px) 50vw, 25vw"
        />
        {isCover && (
          <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-gold text-brand-black font-subhead text-[11px] font-bold look-new:bg-ground look-new:text-white look-new:text-xs">
            <Star className="size-3 fill-current" aria-hidden="true" /> Banner
          </span>
        )}
        {hidden && (
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white text-charcoal font-subhead text-[11px] font-bold look-new:text-xs">
            <EyeOff className="size-3" aria-hidden="true" /> Hidden on your page
          </span>
        )}
        <form action={deleteAction} className="absolute top-2 right-2">
          <input type="hidden" name="media_id" value={item.id} />
          <button
            type="submit"
            disabled={isDeleting}
            aria-label="Delete photo"
            onClick={(e) => {
              if (!window.confirm('Delete this photo? This cannot be undone.')) {
                e.preventDefault()
              }
            }}
            className="inline-flex items-center justify-center size-7 rounded-lg bg-brand-black/70 text-white hover:bg-red-600 disabled:opacity-50 transition-colors backdrop-blur-sm look-new:size-11"
          >
            {isDeleting ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 className="size-3.5" aria-hidden="true" />
            )}
          </button>
        </form>
      </div>
      <div className="px-3 py-2 space-y-1.5">
        <AltTextForm item={item} />
        {albums && (
          <PhotoAlbumField
            key={albums.byId[item.id] ?? ''}
            listingId={listingId}
            mediaId={item.id}
            album={albums.byId[item.id] ?? null}
            canFile={albums.canFile}
          />
        )}

        {!isCover && (
          <button
            type="button"
            onClick={() => onUseAsBanner({ url: imageUrl, remote: true })}
            className="w-full inline-flex items-center justify-center gap-1 h-7 rounded font-subhead text-xs font-semibold text-brand-black bg-pale-lavender hover:bg-amber-gold transition-colors look-new:hover:bg-ink look-new:hover:text-white look-new:h-11"
          >
            <Star className="size-3" aria-hidden="true" />
            Use as Banner
          </button>
        )}

        {[deleteState].map(
          (s, i) =>
            s &&
            'error' in s && (
              <div key={i} role="alert" className="flex items-center gap-1">
                <AlertCircle className="size-3 text-red-500 shrink-0" aria-hidden="true" />
                <p className="font-body text-xs text-red-600">{s.error}</p>
              </div>
            )
        )}
      </div>
    </li>
  )
}

// Resize and re-encode to JPEG at up to 2400px on the longest side, the largest
// we store (IMAGE_MAX_EDGE), so a good photo keeps all the detail the page can show.
export async function compressImage(file: File, maxPx = 2400, quality = 0.9): Promise<File> {
  return new Promise((resolve) => {
    const img = new window.Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      const scale = Math.min(1, maxPx / Math.max(img.width, img.height))
      const w = Math.round(img.width * scale)
      const h = Math.round(img.height * scale)
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve(file)
        return
      }
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, 0, 0, w, h)
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file)
            return
          }
          resolve(new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }))
        },
        'image/jpeg',
        quality
      )
    }
    img.onerror = () => resolve(file)
    img.src = url
  })
}

/**
 * The question an AI-made gallery image gets (ticket 300). Flyers and ads may
 * be AI-made and are filed under Flyers & Ads; anything else must be real.
 */
export function AiPurposeQuestion({
  busy,
  onFlyer,
  onNo,
}: {
  busy: boolean
  onFlyer: () => void
  onNo: () => void
}) {
  return (
    <div
      role="alertdialog"
      aria-labelledby="ai-purpose-title"
      aria-describedby="ai-purpose-body"
      className="rounded-lg border border-amber-gold/40 bg-amber-gold/10 px-3 py-3 space-y-2 look-new:bg-[#ECEBEF] look-new:border-[#85838A]"
      data-ai-purpose=""
    >
      <p id="ai-purpose-title" className="font-subhead text-sm font-semibold text-brand-black">
        This Looks AI-Made. Is It a Flyer or Ad?
      </p>
      <p id="ai-purpose-body" className="font-body text-xs text-charcoal-soft">
        Flyers and ads can use AI images and go under {FLYERS_ALBUM}. Photos of what you sell must
        be real, so customers know what they are buying.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onFlyer}
          disabled={busy}
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-amber-gold text-brand-black font-subhead font-bold text-sm hover:bg-light-gold disabled:opacity-50 transition-colors look-new:bg-ground look-new:text-white look-new:hover:bg-ink look-new:h-11"
        >
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          Yes, Flyer or Ad
        </button>
        <button
          type="button"
          onClick={onNo}
          disabled={busy}
          className="h-9 px-3 rounded-lg border border-charcoal/20 font-subhead font-semibold text-sm text-charcoal hover:bg-charcoal/5 disabled:opacity-50 transition-colors look-new:h-11"
        >
          No
        </button>
      </div>
    </div>
  )
}

function MediaUploadForm({
  listingId,
  citySlug,
  near,
  forEvent,
}: {
  listingId: string
  citySlug?: string | null
  near?: CreativeNear | null
  forEvent: boolean
}) {
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [compressedFile, setCompressedFile] = useState<File | null>(null)
  const [isCompressing, setIsCompressing] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Ticket 300: the real-photo tick, the AI check on the original file (the
  // compressed copy has no metadata left), and the flyer question.
  const [confirmed, setConfirmed] = useState(false)
  // Ticket 453: an event's owner says which it is, because a flyer is not a
  // real photo and should not need that tick.
  const [isFlyer, setIsFlyer] = useState(false)
  const [aiHint, setAiHint] = useState(false)
  const [askPurpose, setAskPurpose] = useState(false)
  const [showCreative, setShowCreative] = useState(false)
  // Ticket 311: the size of the photo as picked, before compression. A soft
  // photo waits for Upload Anyway; a tiny one is refused here.
  const [quality, setQuality] = useState<PhotoQuality | null>(null)
  const [blurOk, setBlurOk] = useState(false)

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) {
      setPreview(null)
      setCompressedFile(null)
      setAiHint(false)
      setAskPurpose(false)
      setQuality(null)
      setBlurOk(false)
      return
    }
    setError(null)
    setShowCreative(false)
    setBlurOk(false)
    const size = await readImageSize(file)
    const q = size ? photoQuality(size.width, size.height, 'gallery') : null
    if (q?.level === 'too_small') {
      handleClear()
      setError(q.tip)
      setShowCreative(true)
      return
    }
    setQuality(q)
    setPreview(URL.createObjectURL(file))
    setIsCompressing(true)
    let looksAi = false
    try {
      looksAi = checkProvenance(new Uint8Array(await file.arrayBuffer())).aiMade
    } catch {
      looksAi = false
    }
    setAiHint(looksAi)
    setAskPurpose(looksAi)
    const compressed = await compressImage(file)
    setCompressedFile(compressed)
    setIsCompressing(false)
  }

  function handleClear() {
    setPreview(null)
    setCompressedFile(null)
    setError(null)
    setAiHint(false)
    setAskPurpose(false)
    setQuality(null)
    setBlurOk(false)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  function handleNotFlyer() {
    handleClear()
    setShowCreative(true)
  }

  function handleUploadAnyway() {
    setBlurOk(true)
    // With the tick already given and no flyer question to answer, go now.
    if (!askPurpose && (confirmed || isFlyer)) void upload(isFlyer)
  }

  function handleChooseAnother() {
    handleClear()
    fileInputRef.current?.click()
  }

  async function upload(asFlyer: boolean) {
    if (!compressedFile || isCompressing || isUploading) return
    setError(null)
    setIsUploading(true)

    // `compressedFile` is always re-encoded JPEG on the happy path. Only the
    // canvas-failure fallback forwards the original bytes, and the route
    // answers a type it does not store with a readable 400. The file input
    // offers JPEG, PNG and WebP only (ticket 311), the types the route stores.
    const fd = new FormData()
    fd.append('file', compressedFile, compressedFile.name)
    fd.append('bucket', 'listing-media')
    fd.append('entity_id', listingId)
    fd.append('media_role', 'gallery')
    if (confirmed) fd.append('confirm_real', '1')
    if (aiHint) fd.append('ai_hint', '1')
    if (asFlyer) fd.append('photo_purpose', 'promo')

    try {
      const res = await fetch('/api/upload', { method: 'POST', body: fd })
      const data = (await res.json()) as { error?: string; code?: string }
      if (res.status === 422 && data.code === AI_NEEDS_PURPOSE_CODE) {
        // The server found what the browser missed (the fallback path sends
        // the original bytes). Ask the same question.
        setAiHint(true)
        setAskPurpose(true)
      } else if (!res.ok) {
        setError(data.error ?? 'Upload failed. Please try again.')
      } else {
        handleClear()
        setIsFlyer(false)
        router.refresh()
      }
    } catch {
      setError('Upload failed. Please check your connection and try again.')
    } finally {
      setIsUploading(false)
    }
  }

  async function handleSubmit(e: { preventDefault(): void }) {
    e.preventDefault()
    if (!confirmed && !isFlyer) return
    await upload(isFlyer)
  }

  const isBusy = isCompressing || isUploading
  const needsBlurAnswer = Boolean(preview) && quality?.level === 'soft' && !blurOk

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {preview ? (
        <div className="relative rounded-lg overflow-hidden border border-charcoal/15 bg-charcoal/5 aspect-video w-full max-w-xs mx-auto">
          <Image src={preview} alt="Upload preview" fill className="object-contain" />
          <button
            type="button"
            onClick={handleClear}
            aria-label="Remove selected photo"
            className="absolute top-2 right-2 size-7 flex items-center justify-center rounded-lg bg-brand-black/70 text-white hover:bg-red-600 transition-colors look-new:size-11"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-full rounded-lg border-2 border-dashed border-charcoal/20 px-4 py-8 text-center hover:border-amber-gold/40 hover:bg-amber-gold/5 transition-colors group"
        >
          <ImagePlus
            className="size-8 text-charcoal/25 group-hover:text-amber/50 mx-auto mb-2 transition-colors"
            aria-hidden="true"
          />
          <p className="font-subhead text-sm font-semibold text-charcoal-soft group-hover:text-charcoal-soft">
            Click to Choose a Photo
          </p>
          <p className="font-body text-xs text-charcoal-faint mt-0.5">
            JPEG, PNG or WebP · best 1920px wide or larger
          </p>
        </button>
      )}

      {preview && quality && quality.level !== 'soft' && (
        <p
          className="flex items-start gap-1.5 font-body text-xs text-charcoal-soft"
          data-photo-quality={quality.level}
        >
          <CheckCircle className="size-3.5 mt-px shrink-0 text-green-600" aria-hidden="true" />
          <span>
            <span className="font-semibold text-charcoal">{quality.label}.</span>
            {quality.tip && ` ${quality.tip}`}
          </span>
        </p>
      )}

      {needsBlurAnswer && quality && (
        <QualityWarning
          title={quality.label}
          busy={isBusy}
          creativeArea={{ citySlug, near }}
          onAnyway={handleUploadAnyway}
          onAnother={handleChooseAnother}
        >
          <p>{quality.tip}</p>
        </QualityWarning>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Choose photo to upload"
      />

      {askPurpose && preview && !needsBlurAnswer && (
        <AiPurposeQuestion busy={isBusy} onFlyer={() => void upload(true)} onNo={handleNotFlyer} />
      )}

      {!askPurpose && forEvent && (
        <fieldset data-event-photo-kind="">
          <legend className="font-subhead text-xs font-semibold text-charcoal-soft">
            What Are You Adding?
          </legend>
          {[
            { flyer: false, label: EVENT_REAL_LABEL, checked: confirmed },
            { flyer: true, label: EVENT_FLYER_LABEL, checked: isFlyer },
          ].map((o) => (
            <label key={o.label} className="flex min-h-11 items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="event_photo_kind"
                checked={o.checked}
                onChange={() => {
                  setConfirmed(!o.flyer)
                  setIsFlyer(o.flyer)
                }}
                className="size-4 shrink-0 accent-amber-gold look-new:accent-[#08080a]"
              />
              <span className="font-body text-sm text-charcoal">{o.label}</span>
            </label>
          ))}
        </fieldset>
      )}

      {!askPurpose && !forEvent && (
        <label className="flex items-start gap-2 cursor-pointer look-new:min-h-11" data-confirm-real="">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            className="mt-0.5 size-4 accent-amber-gold look-new:accent-[#08080a]"
          />
          <span className="font-body text-sm text-charcoal">{CONFIRM_REAL_LABEL}</span>
        </label>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2"
        >
          <AlertCircle className="size-4 text-red-500 shrink-0" aria-hidden="true" />
          <p className="font-body text-sm text-red-700">{error}</p>
        </div>
      )}

      {preview && !askPurpose && !needsBlurAnswer && (
        <button
          type="submit"
          disabled={isBusy || (!confirmed && !isFlyer)}
          className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-amber-gold text-brand-black font-subhead font-bold text-sm hover:bg-light-gold disabled:opacity-50 disabled:cursor-not-allowed transition-colors look-new:bg-ground look-new:text-white look-new:hover:bg-ink look-new:h-11"
        >
          {isCompressing ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Preparing…
            </>
          ) : isUploading ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Uploading…
            </>
          ) : (
            <>
              <Upload className="size-4" aria-hidden="true" /> Upload Photo
            </>
          )}
        </button>
      )}

      <p className="font-body text-xs text-charcoal-soft" data-real-photos-note="">
        {forEvent
          ? 'Photos of your event must be real. AI images are fine for flyers and ads.'
          : 'Gallery photos must be real photos of what you sell. AI images are fine for flyers and ads.'}{' '}
        <Link
          href={REAL_PHOTOS_GUIDELINE_HREF}
          className="underline underline-offset-2 hover:text-brand-black"
        >
          Real Photos Rule
        </Link>
      </p>

      {showCreative ? (
        <FindACreative citySlug={citySlug} near={near} />
      ) : needsBlurAnswer ? null : (
        <FindACreative citySlug={citySlug} near={near} soft />
      )}
    </form>
  )
}

/** A stored path, or a full address left over from older covers. */
function bannerUrl(storageUrl: string, path: string): string {
  return path.startsWith('http') ? path : `${storageUrl}/listing-media/${path}`
}

export function MediaGrid({
  media,
  supabaseStorageUrl,
  listingId,
  coverImagePath,
  hiddenIds,
  logo,
  albums,
  fullPageMissing,
  pageLook,
  fullPageUpsell = false,
  citySlug = null,
  photoLimit = null,
  near = null,
  forEvent = false,
}: Props) {
  const [cropSource, setCropSource] = useState<BannerSource | null>(null)
  const closeCrop = () => {
    if (cropSource && !cropSource.remote) URL.revokeObjectURL(cropSource.url)
    setCropSource(null)
  }

  return (
    <div className="rounded-xl border border-charcoal/10 bg-white">
      <div className="px-5 py-4 border-b border-charcoal/8">
        <h2 className="font-headline text-base text-brand-black">Photos</h2>
        <p className="font-body text-xs text-charcoal-soft mt-0.5">
          {forEvent
            ? 'Show the venue, past events or who’s taking part, or add your flyer.'
            : 'Add photos to showcase your business.'}{' '}
          Each photo&rsquo;s alt text shows as its caption on
          your page and helps people using screen readers and search. Upload at <strong className="font-semibold">1920px wide or larger</strong> for
          the sharpest photos.
        </p>
        <details
          className="mt-2 rounded-lg border border-charcoal/10 bg-charcoal/[0.03] px-3 py-2"
          data-photo-tips=""
        >
          <summary className="cursor-pointer font-subhead text-xs font-semibold text-brand-black look-new:py-3.5">
            Photo Tips
          </summary>
          <ul className="mt-2 space-y-1 font-body text-xs text-charcoal-soft">
            {PHOTO_TIPS.map((tip) => (
              <li key={tip.id}>
                <span className="font-semibold text-charcoal">{tip.title}:</span> {tip.text}
                {tip.id === 'real' && (
                  <>
                    {' '}
                    <Link
                      href={REAL_PHOTOS_GUIDELINE_HREF}
                      className="underline underline-offset-2 hover:text-brand-black"
                    >
                      Real Photos Rule
                    </Link>
                  </>
                )}
              </li>
            ))}
          </ul>
        </details>
        {fullPageUpsell && (
          <p className="font-body text-sm text-charcoal mt-2" data-full-page-note="">
            The full page layout, with your photos in a gallery and your story in chapters, comes
            with Starter.{' '}
            <Link href={`/dashboard/upgrade?page=${listingId}`} className="underline underline-offset-2 hover:text-brand-black">
              See Plans
            </Link>
          </p>
        )}
        {fullPageMissing && (
          <p className="font-body text-sm text-charcoal mt-2" data-full-page-note="">
            {fullPageMissing.length === 0
              ? 'Your page has a banner photo, 4 gallery photos and a description, so it shows the full page layout.'
              : `A banner photo, 4 gallery photos and a description turn on the full page layout. Still needed: ${listWords(fullPageMissing)}.`}
          </p>
        )}
      </div>
      <div className="px-5 py-4 space-y-4">
        {logo && (
          <LogoPanel
            listingId={listingId}
            logoUrl={logo.url}
            creator={logo.creator}
            claimed={logo.claimed}
            creativeArea={{ citySlug, near }}
          />
        )}
        <BannerPanel
          listingId={listingId}
          bannerUrl={coverImagePath ? bannerUrl(supabaseStorageUrl, coverImagePath) : null}
          onCrop={setCropSource}
          creativeArea={{ citySlug, near }}
        />
        {pageLook && <PageLookPanel listingId={listingId} {...pageLook} />}
        {albums && media.length > 0 && (
          <PhotoAlbumsPanel
            listingId={listingId}
            mediaIds={media.map((m) => m.id)}
            albums={albums}
          />
        )}
        {media.length > 0 && (
          <ul className={cn('grid grid-cols-2 md:grid-cols-3 gap-3', !forEvent && 'lg:grid-cols-4')}>
            {media.map((item) => (
              <MediaCard
                key={item.id}
                item={item}
                supabaseStorageUrl={supabaseStorageUrl}
                isCover={item.file_path === coverImagePath}
                hidden={hiddenIds?.has(item.id) ?? false}
                onUseAsBanner={setCropSource}
                listingId={listingId}
                albums={albums}
              />
            ))}
          </ul>
        )}
        {photoLimit !== null && (
          <p className="font-subhead text-xs font-semibold text-charcoal-soft" data-photos-used="">
            {media.length} of {photoLimit} Photos Used
          </p>
        )}
        <MediaUploadForm
          listingId={listingId}
          citySlug={citySlug}
          near={near}
          forEvent={forEvent}
        />

      </div>
      <BannerCropDialog
        key={cropSource?.url ?? 'none'}
        listingId={listingId}
        source={cropSource}
        onClose={closeCrop}
      />
    </div>
  )
}
