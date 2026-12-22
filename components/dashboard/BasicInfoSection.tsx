'use client'

import { useSaveLabel } from './SaveLabel'
import { Loader2, CheckCircle, AlertCircle } from 'lucide-react'
import { updateListingContentAction } from '@/lib/actions/dashboard/updateListingContent'
import { CollectiveSubmit, useSectionSave } from '@/components/listings/finish/ProfileSave'

interface Props {
  listingId: string
  name: string
  tagline: string | null
  /** An event's editor: the words say event, not business (ticket 453). */
  forEvent?: boolean
  /** Unsaved typing, for a live preview beside the form (ticket 129). */
  onDraftChange?: (patch: { name?: string; tagline?: string }) => void
}

export function BasicInfoSection({ listingId, name, tagline, forEvent = false, onDraftChange }: Props) {
  const {
    state,
    pending: isPending,
    collective,
    formProps,
  } = useSectionSave({
    id: 'basics',
    label: 'Basics',
    action: updateListingContentAction,
  })
  const saveLabel = useSaveLabel()

  return (
    <div className="rounded-xl border border-charcoal/10 bg-white">
      <div className="px-5 py-4 border-b border-charcoal/8">
        <h2 className="font-headline text-base text-brand-black">Basic Info</h2>
        <p className="font-body text-xs text-charcoal-soft mt-0.5">
          Your {forEvent ? 'event' : 'business'} name and tagline appear on your public page.
        </p>
      </div>
      <form {...formProps} className="px-5 py-4 space-y-4">
        <input type="hidden" name="listing_id" value={listingId} />

        <div>
          <label
            htmlFor="bi-name"
            className="block font-subhead text-xs font-semibold text-charcoal-soft mb-1"
          >
            {forEvent ? 'Event Name' : 'Business Name'} <span aria-hidden="true">*</span>
          </label>
          <input
            id="bi-name"
            name="name"
            type="text"
            defaultValue={name}
            onChange={(e) => onDraftChange?.({ name: e.target.value })}
            required
            maxLength={200}
            className="w-full px-3 py-2 rounded-lg border border-charcoal/20 font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/40 look-new:min-h-11"
          />
        </div>

        <div>
          <label
            htmlFor="bi-tagline"
            className="block font-subhead text-xs font-semibold text-charcoal-soft mb-1"
          >
            Tagline
          </label>
          <input
            id="bi-tagline"
            name="tagline"
            type="text"
            defaultValue={tagline ?? ''}
            onChange={(e) => onDraftChange?.({ tagline: e.target.value })}
            maxLength={140}
            placeholder={`One-line description of your ${forEvent ? 'event' : 'business'}`}
            className="w-full px-3 py-2 rounded-lg border border-charcoal/20 font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/40 look-new:min-h-11"
          />
        </div>

        {state && 'error' in state && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2"
          >
            <AlertCircle className="size-4 text-red-500 shrink-0" aria-hidden="true" />
            <p className="font-body text-sm text-red-700">{state.error}</p>
          </div>
        )}
        {!collective && state && 'success' in state && (
          <div className="flex items-center gap-2 rounded-lg bg-green-50 border border-green-200 px-3 py-2">
            <CheckCircle className="size-4 text-green-600 shrink-0" aria-hidden="true" />
            <p className="font-body text-sm text-green-700">Saved.</p>
          </div>
        )}

        {collective ? (
          <CollectiveSubmit />
        ) : (
          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-2 h-9 px-5 rounded-lg bg-amber-gold text-brand-black font-subhead font-bold text-sm hover:bg-light-gold disabled:opacity-50 disabled:cursor-not-allowed transition-colors look-new:bg-ground look-new:text-white look-new:hover:bg-ink look-new:h-11"
            >
              {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {isPending ? 'Saving…' : saveLabel}
            </button>
          </div>
        )}
      </form>
    </div>
  )
}
