import Link from 'next/link'
import { Clock, Store } from 'lucide-react'

import { EmptyState } from '@/components/ui/empty-state'
import { Card } from '@/components/signed-in/kit/Card'
import { EmptyState as KitEmptyState } from '@/components/signed-in/kit/EmptyState'
import { BTN_PRIMARY, TEXT_LINK } from '@/components/signed-in/member/look'

interface GetListedEmptyStateProps {
  /** Ticket 374: businesses this person has an open claim on (pending or under review). */
  claimsInReview?: string[]
  /** Ticket 374: they came from a paid plan on Pricing, which needs a page first. */
  forPlan?: boolean
  /** Ticket 422: the kit look, only while FEATURE_SIGNED_IN_REFRESH is on. */
  fresh?: boolean
}

/**
 * What a signed-in user with no listing sees on /dashboard and
 * /dashboard/pages (ticket 050, "No listing" state). Ownership comes only
 * from listings.owner_user_id, so this covers someone who said "I own a
 * business" at sign-up but hasn't claimed or added one yet. Both ways in are
 * offered here, because the person can't know which one applies until they
 * search.
 *
 * Ticket 374: someone whose claim is still being checked saw "Find My Business
 * to Claim" again, as if the claim was lost. They now see the claim first.
 */
export function GetListedEmptyState({ claimsInReview = [], forPlan = false, fresh = false }: GetListedEmptyStateProps) {
  if (fresh) return <FreshEmpty names={claimsInReview} forPlan={forPlan} />
  if (claimsInReview.length > 0) {
    return <ClaimInReviewCard names={claimsInReview} forPlan={forPlan} />
  }
  return (
    <EmptyState
      heading="Create Your Page on The BLACQList"
      body={
        forPlan
          ? 'Plans are for your page, so start there. Find your business to claim it, or make a new page. Then pick your plan.'
          : "Let's get you found. Find your business to claim it, or make a new page."
      }
      action={{ href: '/claim', label: 'Find My Business to Claim' }}
      secondaryAction={{ href: '/add-business', label: 'Create a New Page' }}
      icon={Store}
    />
  )
}

function ClaimInReviewCard({ names, forPlan }: { names: string[]; forPlan: boolean }) {
  const [first, ...rest] = names
  const more = rest.length === 1 ? ' and 1 more' : rest.length > 1 ? ` and ${rest.length} more` : ''
  return (
    <section
      aria-labelledby="claim-review-h"
      className="rounded-xl border border-charcoal/10 bg-white p-6"
    >
      <div className="flex items-start gap-3">
        <Clock className="mt-0.5 size-5 shrink-0 text-amber" aria-hidden="true" />
        <div className="space-y-2">
          <h2 id="claim-review-h" className="font-headline text-lg text-brand-black">
            Your Claim Is in Review
          </h2>
          <p className="font-body text-sm text-charcoal">
            We&apos;re checking your claim for <strong>{first}</strong>
            {more}. This usually takes 3–5 business days. We&apos;ll email you when it&apos;s
            approved, and the page will show up here.
          </p>
          {forPlan && (
            <p className="font-body text-sm text-charcoal">
              You can pick a plan once the page is yours.
            </p>
          )}
          <p className="font-body text-sm text-charcoal-soft">
            Have another business?{' '}
            <Link
              href="/claim"
              className="text-amber underline underline-offset-2 hover:text-light-gold"
            >
              Claim It
            </Link>{' '}
            or{' '}
            <Link
              href="/add-business"
              className="text-amber underline underline-offset-2 hover:text-light-gold"
            >
              Create a New Page
            </Link>
            .
          </p>
        </div>
      </div>
    </section>
  )
}

/**
 * Ticket 422: the same words on the kit. One Primary (rule 11), no gold pill
 * (no gold on light); the claim in review is a plain Card.
 */
function FreshEmpty({ names, forPlan }: { names: string[]; forPlan: boolean }) {
  if (names.length === 0) {
    return (
      <KitEmptyState
        title="Create Your Page on The BLACQList"
        body={
          forPlan
            ? 'Plans are for your page, so start there. Find your business to claim it, or make a new page. Then pick your plan.'
            : "Let's get you found. Find your business to claim it, or make a new page."
        }
        actions={
          <>
            <Link href="/claim" className={BTN_PRIMARY}>
              Find My Business to Claim
            </Link>
            <Link href="/add-business" className={TEXT_LINK}>
              Create a New Page
            </Link>
          </>
        }
      />
    )
  }
  const [first, ...rest] = names
  const more = rest.length === 1 ? ' and 1 more' : rest.length > 1 ? ` and ${rest.length} more` : ''
  return (
    <Card title="Your Claim Is in Review" titleId="claim-review-h">
      <div className="grid gap-3 font-body text-base text-charcoal">
        <p>
          We&apos;re checking your claim for <strong className="text-ink">{first}</strong>
          {more}. This usually takes 3–5 business days. We&apos;ll email you when it&apos;s approved, and
          the page will show up here.
        </p>
        {forPlan && <p>You can pick a plan once the page is yours.</p>}
        <p className="flex flex-wrap items-center gap-x-2">
          Have another business?
          <Link href="/claim" className={TEXT_LINK}>
            Claim It
          </Link>
          or
          <Link href="/add-business" className={TEXT_LINK}>
            Create a New Page
          </Link>
        </p>
      </div>
    </Card>
  )
}
