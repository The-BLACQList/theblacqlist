'use client'

import { useState, useTransition } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Flag, Loader2 } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { reportPhotoAction } from '@/lib/actions/media/reportPhoto'
import { PHOTO_REPORT_NOTE_MAX, PHOTO_REPORT_REASONS, type PhotoReportReason } from '@/lib/media/realPhotos'

// =============================================================================
// Report This Photo (ticket 300)
// =============================================================================
// The stack gallery's lightbox shows the form for the photo on screen; the
// chapters layout, whose lightbox is plain script, gets one "Report a Photo"
// button that opens a picker. Both send the same server action. Live pages
// only: sample pages leave these out.
// =============================================================================

export interface ReportablePhoto {
  id: string
  src: string
  alt: string
}

/** The "AI-Made" tag on a flyer or ad an owner kept with an AI marker. */
export function AiMadeTag({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full bg-brand-black/75 px-2 py-0.5 font-subhead text-[11px] font-bold uppercase tracking-wide text-white ${className}`}
      data-ai-made=""
    >
      AI-Made
    </span>
  )
}

export function ReportPhotoForm({
  listingId,
  mediaId,
  onCancel,
}: {
  listingId: string
  mediaId: string
  onCancel: () => void
}) {
  const [reason, setReason] = useState<PhotoReportReason | null>(null)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [signInHref, setSignInHref] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [pending, startTransition] = useTransition()

  if (sent) {
    return (
      <div className="space-y-2" data-photo-report="sent">
        <p className="font-body text-sm text-brand-black">
          Thanks. The BLACQList team will take a look at this photo.
        </p>
        <button
          type="button"
          onClick={onCancel}
          className="font-subhead text-sm font-semibold text-charcoal-soft underline underline-offset-2 hover:text-brand-black"
        >
          Close
        </button>
      </div>
    )
  }

  return (
    <form
      className="space-y-3"
      data-photo-report="form"
      onSubmit={(e) => {
        e.preventDefault()
        if (!reason) {
          setError('Pick a reason.')
          return
        }
        setError(null)
        startTransition(async () => {
          const result = await reportPhotoAction({ listingId, mediaId, reason, note })
          if (result.ok) {
            setSent(true)
            return
          }
          setError(result.error)
          if (result.signIn) {
            setSignInHref(`/sign-in?next=${encodeURIComponent(window.location.pathname)}`)
          }
        })
      }}
    >
      <fieldset className="space-y-1.5">
        <legend className="mb-1 font-subhead text-sm font-semibold text-brand-black">
          What&rsquo;s Wrong with This Photo?
        </legend>
        {PHOTO_REPORT_REASONS.map((r) => (
          <label key={r.value} className="flex cursor-pointer items-center gap-2 font-body text-sm text-charcoal">
            <input
              type="radio"
              name="photo-report-reason"
              value={r.value}
              checked={reason === r.value}
              onChange={() => setReason(r.value)}
              className="size-4 accent-amber-gold"
            />
            {r.label}
          </label>
        ))}
      </fieldset>
      <label className="block">
        <span className="font-body text-xs text-charcoal-soft">Anything else? (optional)</span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={PHOTO_REPORT_NOTE_MAX}
          rows={2}
          className="mt-1 w-full rounded-lg border border-charcoal/20 px-3 py-2 font-body text-sm text-brand-black"
        />
      </label>
      {error && (
        <p role="alert" className="font-body text-sm text-red-700">
          {error}{' '}
          {signInHref && (
            <Link href={signInHref} className="font-semibold underline underline-offset-2">
              Sign In
            </Link>
          )}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-gold px-3 font-subhead text-sm font-bold text-brand-black hover:bg-light-gold disabled:opacity-50"
        >
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          Send Report
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="h-9 rounded-lg border border-charcoal/20 px-3 font-subhead text-sm font-semibold text-charcoal hover:bg-charcoal/5"
        >
          Cancel
        </button>
      </div>
    </form>
  )
}

/** One "Report a Photo" button that opens a picker, then the form. */
export function ReportPhotoPicker({
  listingId,
  photos,
  className = '',
}: {
  listingId: string
  photos: readonly ReportablePhoto[]
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  if (photos.length === 0) return null

  const close = () => {
    setOpen(false)
    setPicked(null)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 font-subhead text-xs font-semibold opacity-70 hover:opacity-100 ${className}`}
        data-report-photo=""
      >
        <Flag className="size-3.5" aria-hidden="true" />
        Report a Photo
      </button>
      <Dialog open={open} onOpenChange={(o) => !o && close()}>
        <DialogContent className="max-h-[92dvh] max-w-lg overflow-y-auto p-5 sm:p-6">
          <DialogHeader>
            <DialogTitle className="font-headline text-lg text-brand-black">Report a Photo</DialogTitle>
            <DialogDescription className="font-body text-sm text-charcoal-soft">
              Photos of what a business sells should be real. Tell us about one that isn&rsquo;t.
            </DialogDescription>
          </DialogHeader>
          {picked === null ? (
            <ul className="grid grid-cols-3 gap-2" aria-label="Choose a photo">
              {photos.map((p, i) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setPicked(p.id)}
                    aria-label={`Photo ${i + 1}${p.alt ? `: ${p.alt}` : ''}`}
                    className="relative block aspect-square w-full overflow-hidden rounded-lg focus-visible:outline-2 focus-visible:outline-amber-gold"
                  >
                    <Image src={p.src} alt="" fill sizes="160px" className="object-cover" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <ReportPhotoForm listingId={listingId} mediaId={picked} onCancel={close} />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
