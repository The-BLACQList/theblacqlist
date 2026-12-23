'use client'

import { useActionState } from 'react'
import {
  KIT_BOX,
  KIT_ERROR,
  KIT_FIELD,
  KIT_LABEL,
  KIT_SECONDARY,
  KIT_WORDS,
} from '@/components/admin/refresh/buttons'
import { updateTrustTier } from '@/lib/actions/admin/updateTrustTier'
import type { UpdateTrustTierState } from '@/lib/actions/admin/updateTrustTier'
import { MANUAL_TRUST_TIERS, TRUST_TIER_META } from '@/lib/constants/listing'

interface Props {
  listingId: string
  currentTier: string
}

const initial: UpdateTrustTierState = {}

// Canonical ladder from lib/constants/listing.ts — do not redeclare. The old
// local list offered 'Unverified', which is not a valid trust_tier: the DB
// CHECK rejected it every time and the admin only saw "Please try again".
const TIERS = MANUAL_TRUST_TIERS.map((value) => ({
  value,
  label: TRUST_TIER_META[value].label,
}))

export function TrustTierActions({ listingId, currentTier }: Props) {
  const [state, action, pending] = useActionState(updateTrustTier, initial)

  if (state.success) {
    return (
      <p role="status" className={`font-body ${KIT_BOX} ${KIT_WORDS}`}>
        Trust tier updated. Refresh to see the new value.
      </p>
    )
  }

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="listing_id" value={listingId} />

      <div className="flex flex-col gap-1.5">
        <label htmlFor="trust-tier-select" className={`font-subhead ${KIT_LABEL}`}>
          New Tier
        </label>
        <select
          id="trust-tier-select"
          name="trust_tier"
          defaultValue={currentTier}
          className={`w-full border font-body focus:outline-none focus:ring-2 focus:ring-amber-gold/40 ${KIT_FIELD}`}
        >
          {TIERS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="trust-tier-reason" className={`font-subhead ${KIT_LABEL}`}>
          Reason{' '}
        </label>
        <textarea
          id="trust-tier-reason"
          name="reason"
          required
          rows={2}
          placeholder="Reason for change…"
          className={`w-full border font-body focus:outline-none focus:ring-2 focus:ring-amber-gold/40 resize-none placeholder:text-transparent ${KIT_FIELD}`}
        />
      </div>

      {state.error && (
        <p role="alert" className={`${KIT_ERROR}`}>
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className={`transition-colors font-subhead ${KIT_SECONDARY}`}
      >
        {pending ? 'Saving…' : 'Update Tier'}
      </button>
    </form>
  )
}
