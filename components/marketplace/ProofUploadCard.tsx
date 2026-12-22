'use client'

import { useActionState, useState } from 'react'
import { Camera, Loader2 } from 'lucide-react'

import { N_BODY, N_CARD, N_ERROR, N_PRIMARY } from '@/components/signed-in/shop/look'
import { uploadProofPhotoAction } from '@/lib/actions/marketplace/proofPhoto'
import { PROOF_MAX_BYTES } from '@/lib/marketplace/moderation'

// =============================================================================
// Send a Proof Photo, on /dashboard/products (ticket 223 + 355)
// =============================================================================
// The photo is private to The BLACQList team, and it is deleted
// 90 days after the case closes.
// =============================================================================

export function ProofUploadCard({
  requestId,
  productName,
  shopName,
  dueLabel,
  note,
  status,
  late,
}: {
  requestId: string
  productName: string
  shopName: string
  dueLabel: string
  note: string | null
  status: 'requested' | 'uploaded'
  late: boolean
}) {
  const [state, dispatch, pending] = useActionState(uploadProofPhotoAction, null)
  const [tooBig, setTooBig] = useState(false)
  const sent = status === 'uploaded' || state?.ok === true

  return (
    <div
      className={`rounded-xl border border-amber-gold/40 bg-amber-50/60 p-5 space-y-3 look-new:space-y-4 ${N_CARD}`}
      data-proof-request={requestId}
      data-proof-status={sent ? 'uploaded' : 'requested'}
    >
      <div className="flex items-start gap-3">
        <Camera className="size-5 shrink-0 text-charcoal mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-subhead text-sm font-semibold text-brand-black look-new:text-base look-new:text-ink">
            {sent ? 'Proof Photo Sent' : 'Send a Proof Photo'}: {productName}
          </p>
          {sent ? (
            <p className={`font-body text-sm text-charcoal ${N_BODY}`}>
              Thanks. The BLACQList team will take a look and email you.
            </p>
          ) : (
            <>
              <p className={`font-body text-sm text-charcoal ${N_BODY}`}>
                Take a photo of the item next to a handwritten note that says {shopName} and today&rsquo;s date.
                It stays private to The BLACQList team.
              </p>
              <p className={`font-body text-sm text-charcoal ${N_BODY}`}>
                {late
                  ? 'This product is hidden until a photo is approved.'
                  : `Send it by ${dueLabel}. It stays in the Shop while you do.`}
              </p>
            </>
          )}
          {note && !sent && <p className={`font-body text-sm text-charcoal-soft ${N_BODY}`}>Note from Our Team: {note}</p>}
        </div>
      </div>

      {!sent && (
        <form action={dispatch} className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="request_id" value={requestId} />
          <input
            type="file"
            name="photo"
            accept="image/jpeg,image/png,image/webp"
            required
            aria-label="Proof Photo"
            onChange={(e) => setTooBig((e.target.files?.[0]?.size ?? 0) > PROOF_MAX_BYTES)}
            className="font-body text-sm text-charcoal file:mr-3 file:min-h-[44px] file:cursor-pointer file:rounded-full file:border-0 file:bg-amber-gold file:px-5 file:font-subhead file:text-sm file:font-bold file:text-brand-black hover:file:bg-light-gold look-new:max-w-full look-new:text-base look-new:file:border look-new:file:border-solid look-new:file:border-[#85838A] look-new:file:bg-white look-new:file:text-base look-new:file:font-semibold look-new:file:text-ink look-new:hover:file:bg-white"
          />
          <button
            type="submit"
            disabled={pending || tooBig}
            className={`inline-flex items-center gap-2 h-9 px-4 rounded-full bg-amber-gold text-brand-black font-subhead font-bold text-xs hover:bg-light-gold disabled:opacity-50 ${N_PRIMARY}`}
          >
            {pending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
            Send Photo
          </button>
        </form>
      )}
      {tooBig && (
        <p role="alert" className={`font-body text-sm text-red-700 ${N_ERROR}`}>
          That photo is over 10 MB. Try a smaller one.
        </p>
      )}
      {state && !state.ok && (
        <p role="alert" className={`font-body text-sm text-red-700 ${N_ERROR}`}>
          {state.error}
        </p>
      )}
    </div>
  )
}
