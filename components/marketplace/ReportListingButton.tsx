'use client'

import { useState, useTransition } from 'react'
import { Flag, Loader2 } from 'lucide-react'

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { reportListingAction } from '@/lib/actions/marketplace/reportListing'
import { LISTING_REPORT_REASONS, REPORT_NOTE_MAX, type ListingReportReason } from '@/lib/marketplace/moderation'

// =============================================================================
// Report This Listing, on a Shop product (ticket 223)
// =============================================================================
// Signed in or not. The cart gets the same button when the cart page lands
// (ticket 225).
// =============================================================================

export function ReportListingButton({ productId, className = '' }: { productId: string; className?: string }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState<ListingReportReason | null>(null)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [pending, startTransition] = useTransition()

  const close = () => {
    setOpen(false)
    if (sent) return
    setReason(null)
    setNote('')
    setError(null)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 font-subhead text-xs font-semibold text-charcoal-faint hover:text-charcoal ${className}`}
        data-report-listing=""
      >
        <Flag className="size-3.5" aria-hidden="true" />
        Report This Listing
      </button>
      <Dialog open={open} onOpenChange={(o) => !o && close()}>
        <DialogContent className="max-h-[92dvh] max-w-lg overflow-y-auto p-5 sm:p-6">
          <DialogHeader>
            <DialogTitle className="font-headline text-lg text-brand-black">Report This Listing</DialogTitle>
            <DialogDescription className="font-body text-sm text-charcoal-soft">
              Tell us what looks wrong. A person on our team will take a look.
            </DialogDescription>
          </DialogHeader>
          {sent ? (
            <div className="space-y-2" data-listing-report="sent">
              <p className="font-body text-sm text-brand-black">Thanks. The BLACQList team will take a look.</p>
              <button
                type="button"
                onClick={close}
                className="font-subhead text-sm font-semibold text-charcoal-soft underline underline-offset-2 hover:text-brand-black"
              >
                Close
              </button>
            </div>
          ) : (
            <form
              className="space-y-3"
              data-listing-report="form"
              onSubmit={(e) => {
                e.preventDefault()
                if (!reason) {
                  setError('Pick a reason.')
                  return
                }
                setError(null)
                startTransition(async () => {
                  const result = await reportListingAction({ productId, reason, note })
                  if (result.ok) setSent(true)
                  else setError(result.error)
                })
              }}
            >
              <fieldset className="space-y-1.5">
                <legend className="mb-1 font-subhead text-sm font-semibold text-brand-black">
                  What&rsquo;s Wrong with This Listing?
                </legend>
                {LISTING_REPORT_REASONS.map((r) => (
                  <label key={r.value} className="flex cursor-pointer items-center gap-2 font-body text-sm text-charcoal">
                    <input
                      type="radio"
                      name="listing-report-reason"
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
                <span className="font-body text-xs text-charcoal-soft">Anything Else We Should Know?</span>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={REPORT_NOTE_MAX}
                  rows={2}
                  className="mt-1 w-full rounded-lg border border-charcoal/20 px-3 py-2 font-body text-sm text-brand-black"
                />
              </label>
              {error && (
                <p role="alert" className="font-body text-sm text-red-700">
                  {error}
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
                  onClick={close}
                  className="h-9 rounded-lg border border-charcoal/20 px-3 font-subhead text-sm font-semibold text-charcoal hover:bg-charcoal/5"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
