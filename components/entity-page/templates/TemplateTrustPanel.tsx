import Link from 'next/link'
import { TrustTierLabel } from '@/components/entity-page/TrustTierLabel'
import { StatusBadge } from '@/components/ui/status-badge'
import { isFeatureEnabled } from '@/lib/env'
import { ownershipOneLiner, shownOwnershipLabel } from '@/lib/constants/listing'
import type { EntityPageData } from '@/types'

const TIER_DESCRIPTIONS: Record<EntityPageData['trust_tier'], string> = {
  unclaimed:
    'This listing has not yet been claimed by its owner. Information may be incomplete or outdated.',
  claimed: 'The owner manages this page.',
  verified: 'This business has been reviewed and verified by The BLACQList team.',
  certified:
    'This business has met all certification standards set by The BLACQList, including documentation review and community standing.',
}

interface Props {
  entity: EntityPageData
}

/**
 * Compact trust panel for the microsite templates (Living Commerce Index
 * anatomy ⑧): sticky aside on desktop so trust rides alongside the business
 * story without interrupting it.
 */
export function TemplateTrustPanel({ entity }: Props) {
  const isUnclaimed = entity.trust_tier === 'unclaimed'
  // One Quiet Pill (ticket 435): no owner, no mark. The words and the claim link stay.
  const quiet = isFeatureEnabled('discoverRefresh')
  const isCreator = entity.entity_type === 'creator'
  const shownLabel = shownOwnershipLabel(entity.ownership_label, entity.entity_type)

  return (
    <div className="bg-pale-lavender border-t-[3px] border-gold rounded-b-xl p-5 md:p-6">
      <h2 className="font-headline text-[19px] text-brand-black mb-3.5">Trust on The BLACQList</h2>

      {!(quiet && isUnclaimed) && (
        <div className="mb-4">
          {quiet ? (
            <StatusBadge
              tier={entity.trust_tier}
              quiet
              // White here: the soft grey is lost on this grey panel.
              className={entity.trust_tier === 'certified' ? undefined : 'bg-white'}
            />
          ) : (
            <TrustTierLabel tier={entity.trust_tier} />
          )}
        </div>
      )}

      <div className="divide-y divide-charcoal/10 font-body text-[13.5px] text-charcoal">
        <p className="py-2.5">{TIER_DESCRIPTIONS[entity.trust_tier]}</p>
        {/* Black-owned is the default and goes unsaid; Ally and Black Institution
            are named (founder 2026-10-16, creators too 2026-10-19, 2026-12-31). */}
        {shownLabel && (
          <p className="py-2.5">
            Listed as {entity.ownership_label === 'ally' ? 'an' : 'a'}{' '}
            <strong className="text-brand-black">{shownLabel}</strong>.{' '}
            {ownershipOneLiner(entity.ownership_label)}
          </p>
        )}
        {entity.review_count > 0 && (
          <p className="py-2.5">
            <strong className="text-brand-black">
              {entity.review_count.toLocaleString()} review{entity.review_count === 1 ? '' : 's'}
            </strong>{' '}
            from the community · moderated for authenticity
          </p>
        )}
        {isUnclaimed && (
          <p className="py-2.5">
            {isCreator ? 'Is this you?' : 'Is this your business?'}{' '}
            <Link
              href={`/claim/${entity.id}`}
              className="font-subhead font-semibold text-amber hover:text-brand-black underline underline-offset-2 transition-colors duration-150"
            >
              Claim This Listing
            </Link>
          </p>
        )}
        <p className="py-2.5 font-subhead text-xs text-charcoal-soft">
          <Link
            href={`/corrections?listing=${entity.id}`}
            className="hover:text-charcoal underline underline-offset-2 transition-colors duration-150"
          >
            Suggest a Correction
          </Link>
          {' · '}
          <Link
            href="/about/trust"
            className="hover:text-charcoal underline underline-offset-2 transition-colors duration-150"
          >
            How Verification Works
          </Link>
        </p>
      </div>
    </div>
  )
}
