import Link from 'next/link'
import { ChevronRight } from 'lucide-react'

import { FOCUS_RING } from '@/components/account/refresh/look'
import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { FilterTabs } from '@/components/signed-in/kit/FilterTabs'
import { ListRows } from '@/components/signed-in/kit/ListRow'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill } from '@/components/signed-in/kit/StatusPill'

import { BTN_PRIMARY, PAGE, TEXT_LINK, shortDate } from './look'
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
 * empty). Shown only while FEATURE_SIGNED_IN_REFRESH is on; the page keeps
 * today's markup otherwise.
 */
export function ReviewsView({ reviews, show }: { reviews: MemberReview[]; show: ReviewsShow }) {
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

  const replied = reviews.filter((r) => r.ownerReplied)
  const checking = reviews.filter((r) => CHECKING.has(r.status))
  const shown = show === 'replied' ? replied : show === 'checking' ? checking : reviews
  const current = show === 'all' ? BASE : `${BASE}?show=${show}`

  return (
    <div className={PAGE} data-testid="reviews-view">
      {header(true)}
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
  const meta = [shortDate(r.createdAt), r.ownerReplied ? 'Owner Replied' : null].filter(Boolean).join(' · ')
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
    </li>
  )
}
