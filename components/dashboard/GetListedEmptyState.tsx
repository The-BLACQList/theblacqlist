import Link from 'next/link'
import { Card } from '@/components/signed-in/kit/Card'
import { EmptyState as KitEmptyState } from '@/components/signed-in/kit/EmptyState'
import { BTN_PRIMARY, TEXT_LINK } from '@/components/signed-in/member/look'

interface GetListedEmptyStateProps {
  /** Ticket 374: businesses this person has an open claim on (pending or under review). */
  claimsInReview?: string[]
  /** Ticket 374: they came from a paid plan on Pricing, which needs a page first. */
  forPlan?: boolean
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
export function GetListedEmptyState({ claimsInReview = [], forPlan = false }: GetListedEmptyStateProps) {
  return <FreshEmpty names={claimsInReview} forPlan={forPlan} />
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
