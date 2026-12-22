import type { TrustTier } from '@/lib/constants/listing'

/**
 * One Quiet Pill (ticket 435, founder pick 4A, 2026-12-22). Shared by
 * StatusBadge and the map preview, which is built with DOM calls, so the same
 * business wears the same mark in both. A page with no owner has no mark.
 */
export type MarkedTier = Exclude<TrustTier, 'unclaimed'>

const SOFT = { pill: 'bg-[#ECEBEF] text-ink', icon: 'text-amber' }

export const QUIET_PILL: Record<MarkedTier, { label: string; pill: string; icon: string }> = {
  claimed: { label: 'Claimed', ...SOFT },
  verified: { label: 'Verified', ...SOFT },
  certified: { label: 'Certified', pill: 'bg-ground text-white', icon: 'text-gold' },
}

export function quietPillClass(tier: MarkedTier): string {
  return `inline-flex h-[26px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 font-subhead text-[13px] font-semibold leading-none ${QUIET_PILL[tier].pill}`
}
