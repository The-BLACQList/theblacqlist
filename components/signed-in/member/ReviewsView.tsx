import Link from 'next/link'
import { ChevronRight } from 'lucide-react'

import { FOCUS_RING } from '@/components/account/refresh/look'
import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { FilterTabs } from '@/components/signed-in/kit/FilterTabs'
import { ListRows } from '@/components/signed-in/kit/ListRow'
import { Notice } from '@/components/signed-in/kit/Notice'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill } from '@/components/signed-in/kit/StatusPill'

import { BTN_PRIMARY, BTN_SECONDARY, PAGE, TEXT_LINK, shortDate } from './look'
import { Stars } from './Stars'
import { ThinNote } from './ThinNote'

export interface MemberReview {
  id: string
  rating: number
  title: string | null
  body: string | null
  status: string
  rejectionReason: string | null
  createdAt: string
  ownerReplied: boolean
  listingName: string
  listingUrl: string | null
  /** Ticket 478: the member's one later update, while the review is live. */
  update?: MemberReviewUpdate | null
  /** They can write an update now, or fix the one that wasn't published. */
  canUpdate?: boolean
}

export interface MemberReviewUpdate {
  body: string
  status: string
  rejectionReason: string | null
  createdAt: string
  ownerReplied: boolean
}

export type ReviewsShow = 'all' | 'replied' | 'checking'

const BASE = '/account/reviews'
const CHECKING = new Set(['intake', 'pending_approval'])

/** A stored status as the member reads it. Published needs no word (rule 34). */
function statusFor(status: string): { label: string; kind: 'waiting' | 'no' } | null {
  if (CHECKING.has(status)) return { label: 'Being Checked', kind: 'waiting' }
  if (status === 'rejected') return { label: 'Not Published', kind: 'no' }
  if (status === 'removed') return { label: 'Removed', kind: 'no' }
  return null
}

export function reviewsShow(v: string | string[] | undefined): ReviewsShow {
  return v === 'replied' || v === 'checking' ? v : 'all'
}

/**
 * Ticket 419: My Reviews on the List template (board v3 list|filled, thin,
 * empty).
 */
export function ReviewsView({
  reviews,
  show,
  sent = false,
}: {
  reviews: MemberReview[]
  show: ReviewsShow
  /** They just sent an update (478). */
  sent?: boolean
}) {
  const header = (withAction: boolean) => (
    <PageHeader
      eyebrow="My Account"
      title="My Reviews"
      sub="The reviews you have written about places on The BLACQList."
      actions={
        withAction ? (
          <Link href="/discover" className={BTN_PRIMARY}>
            Find a Place to Review
          </Link>
        ) : undefined
      }
    />
  )

  if (reviews.length === 0) {
    return (
      <div className={PAGE} data-testid="reviews-view">
        {header(false)}
        <EmptyState
          title="No Reviews Yet"
          body="When you review a place, it shows here with any reply from the owner. Reviews help other members choose where to go."
          actions={
            <>
              <Link href="/discover" className={BTN_PRIMARY}>
                Find a Place to Review
              </Link>
              <Link href="/account/saved" className={TEXT_LINK}>
                See Places You Saved
              </Link>
            </>
          }
        />
      </div>
    )
  }

  const replied = reviews.filter((r) => r.ownerReplied || r.update?.ownerReplied)
  const checking = reviews.filter((r) => CHECKING.has(r.status) || (r.update && CHECKING.has(r.update.status)))
  const shown = show === 'replied' ? replied : show === 'checking' ? checking : reviews
  const current = show === 'all' ? BASE : `${BASE}?show=${show}`

  return (
    <div className={PAGE} data-testid="reviews-view">
      {header(true)}
      {sent && (
        <Notice tone="done" title="Update Sent">
          We’ll check it before it goes live.
        </Notice>
      )}
      <FilterTabs
        label="Show Reviews"
        all={{ label: 'All', href: BASE, count: reviews.length }}
        tabs={[
          { label: 'Owner Replied', href: `${BASE}?show=replied`, count: replied.length },
          { label: 'Being Checked', href: `${BASE}?show=checking`, count: checking.length },
        ]}
        current={current}
      />
      {shown.length === 0 ? (
        <EmptyState
          compact
          title={show === 'replied' ? 'No Owner Replies Yet' : 'Nothing Being Checked'}
          body={
            show === 'replied'
              ? 'When an owner replies to one of your reviews, it shows here.'
              : 'New reviews are checked before they go live, and show here while they are.'
          }
          actions={
            <Link href={BASE} className={TEXT_LINK}>
              See All Reviews
            </Link>
          }
        />
      ) : (
        <ListRows label="Your Reviews">
          {shown.map((r) => (
            <ReviewRow key={r.id} r={r} />
          ))}
        </ListRows>
      )}
      {show === 'all' && reviews.length === 1 && (
        <ThinNote text="One review so far." href="/discover" label="Review Another Place" />
      )}
    </div>
  )
}

function ReviewRow({ r }: { r: MemberReview }) {
  const status = statusFor(r.status)
  const words = r.body?.trim() || r.title?.trim() || ''
  const meta = [shortDate(r.createdAt, undefined, 'America/New_York'), r.ownerReplied ? 'Owner Replied' : null].filter(Boolean).join(' · ')
  const inner = (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <span
            className={`min-w-0 break-words font-subhead text-base font-semibold text-ink ${r.listingUrl ? 'underline-offset-4 group-hover:underline' : ''}`}
          >
            {r.listingName}
          </span>
          <Stars rating={r.rating} />
          {status && <StatusPill status={r.status} label={status.label} kind={status.kind} />}
        </span>
        {words && <span className="line-clamp-2 font-body text-base text-ink">{words}</span>}
        {r.status === 'rejected' && r.rejectionReason && (
          <span className="font-body text-base text-ink">Why: {r.rejectionReason}</span>
        )}
        <span className="font-subhead text-sm text-charcoal">{meta}</span>
      </span>
    </>
  )
  return (
    <li data-kit="list-row">
      {r.listingUrl ? (
        <Link href={r.listingUrl} className={`group flex min-h-14 items-center gap-4 px-4 py-4 md:px-5 ${FOCUS_RING}`}>
          {inner}
          <ChevronRight className="size-4 shrink-0 text-ink" aria-hidden="true" />
        </Link>
      ) : (
        <div className="flex min-h-14 items-center gap-4 px-4 py-4 md:px-5">{inner}</div>
      )}
      <YourUpdate r={r} />
    </li>
  )
}

/**
 * Ticket 478: under a live review, the button to add one update, or the update
 * they sent and where it stands. A live update needs no pill (rule 34).
 */
function YourUpdate({ r }: { r: MemberReview }) {
  const { update } = r
  const href = `${BASE}/${r.id}/update`
  if (!update) {
    if (!r.canUpdate) return null
    return (
      <div className="px-4 pb-4 md:px-5">
        <Link href={href} className={BTN_SECONDARY} aria-label={`Add an Update to Your Review of ${r.listingName}`}>
          Add an Update
        </Link>
      </div>
    )
  }
  const status = statusFor(update.status)
  const meta = [shortDate(update.createdAt, undefined, 'America/New_York'), update.ownerReplied ? 'Owner Replied' : null].filter(Boolean).join(' · ')
  return (
    <div className="px-4 pb-4 md:px-5">
      <div className="grid justify-items-start gap-1 rounded-xl bg-[#F4F4F7] px-3.5 py-3" data-testid="your-update">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-subhead text-base font-semibold text-ink">Your Update</span>
          {status && <StatusPill status={update.status} label={status.label} kind={status.kind} />}
        </span>
        <p className="min-w-0 max-w-full whitespace-pre-line break-words font-body text-base text-ink">{update.body}</p>
        {update.status === 'rejected' && update.rejectionReason && (
          <p className="min-w-0 max-w-full break-words font-body text-base text-ink">Why: {update.rejectionReason}</p>
        )}
        {update.status === 'published' && <p className="font-subhead text-sm text-charcoal">{meta}</p>}
        {update.status === 'rejected' && r.canUpdate && (
          <Link
            href={href}
            className={`${BTN_SECONDARY} mt-2`}
            aria-label={`Fix and Send Again: Your Update on ${r.listingName}`}
          >
            Fix and Send Again
          </Link>
        )}
      </div>
    </div>
  )
}
