import Link from 'next/link'
import { ChevronRight } from 'lucide-react'

import { FOCUS_RING } from '@/components/account/refresh/look'
import { ClaimWithdrawButton } from '@/components/claim/ClaimWithdrawButton'
import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { FilterTabs } from '@/components/signed-in/kit/FilterTabs'
import { ListRows } from '@/components/signed-in/kit/ListRow'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill, type StatusKind } from '@/components/signed-in/kit/StatusPill'
import { Tag } from '@/components/signed-in/kit/Tag'

import { BTN_PRIMARY, PAGE, TEXT_LINK, shortDate } from './look'
import { ThinNote } from './ThinNote'

export interface MemberClaim {
  id: string
  status: string
  createdAt: string
  listingName: string | null
  listingUrl: string | null
  city: string | null
}

export type ClaimsShow = 'all' | 'waiting' | 'approved' | 'rejected' | 'withdrawn'

const BASE = '/account/claims'
const WAITING = new Set(['pending', 'under_review'])

/** Title Case words for each stored status (rule 35), as today's page says them. */
const STATUS: Record<string, { label: string; kind: StatusKind }> = {
  pending: { label: 'Pending Review', kind: 'waiting' },
  under_review: { label: 'Under Review', kind: 'waiting' },
  approved: { label: 'Approved', kind: 'done' },
  rejected: { label: 'Rejected', kind: 'no' },
  withdrawn: { label: 'Withdrawn', kind: 'plain' },
}

export function claimsShow(v: string | string[] | undefined): ClaimsShow {
  return v === 'waiting' || v === 'approved' || v === 'rejected' || v === 'withdrawn' ? v : 'all'
}

function inShow(c: MemberClaim, show: ClaimsShow): boolean {
  if (show === 'all') return true
  if (show === 'waiting') return WAITING.has(c.status)
  return c.status === show
}

/**
 * Ticket 419: My Claims on the List template. Shown only while
 * FEATURE_SIGNED_IN_REFRESH is on; the page keeps today's markup otherwise.
 * Chips by status (zero chips hidden); a waiting claim keeps its Withdraw.
 */
export function ClaimsView({ claims, show }: { claims: MemberClaim[]; show: ClaimsShow }) {
  const header = (withAction: boolean) => (
    <PageHeader
      eyebrow="My Account"
      title="My Claims"
      sub="Your requests to own a page on The BLACQList."
      actions={
        withAction ? (
          <Link href="/claim" className={BTN_PRIMARY}>
            Claim a Page
          </Link>
        ) : undefined
      }
    />
  )

  if (claims.length === 0) {
    return (
      <div className={PAGE} data-testid="claims-view">
        {header(false)}
        <EmptyState
          title="No Claims Yet"
          body="If you run a place listed on The BLACQList, claim its page to answer reviews and keep its details right."
          actions={
            <Link href="/claim" className={BTN_PRIMARY}>
              Claim a Page
            </Link>
          }
        />
      </div>
    )
  }

  const count = (s: ClaimsShow) => claims.filter((c) => inShow(c, s)).length
  const shown = claims.filter((c) => inShow(c, show))
  const current = show === 'all' ? BASE : `${BASE}?show=${show}`

  return (
    <div className={PAGE} data-testid="claims-view">
      {header(true)}
      <FilterTabs
        label="Show Claims"
        all={{ label: 'All', href: BASE, count: claims.length }}
        tabs={[
          { label: 'In Review', href: `${BASE}?show=waiting`, count: count('waiting') },
          { label: 'Approved', href: `${BASE}?show=approved`, count: count('approved') },
          { label: 'Rejected', href: `${BASE}?show=rejected`, count: count('rejected') },
          { label: 'Withdrawn', href: `${BASE}?show=withdrawn`, count: count('withdrawn') },
        ]}
        current={current}
      />
      {shown.length === 0 ? (
        <EmptyState
          compact
          title="No Claims Here"
          body="None of your claims have this status."
          actions={
            <Link href={BASE} className={TEXT_LINK}>
              See All Claims
            </Link>
          }
        />
      ) : (
        <ListRows label="Your Claims">
          {shown.map((c) => (
            <ClaimRow key={c.id} c={c} />
          ))}
        </ListRows>
      )}
      {show === 'all' && claims.length === 1 && (
        <ThinNote text="One claim so far." href="/claim" label="Claim Another Page" />
      )}
    </div>
  )
}

function ClaimRow({ c }: { c: MemberClaim }) {
  const status = STATUS[c.status] ?? STATUS.pending!
  const name = c.listingName ?? 'Page Unavailable'
  const canWithdraw = WAITING.has(c.status)
  const words = (
    <span className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <span
          className={`min-w-0 break-words font-subhead text-base font-semibold text-ink ${c.listingUrl ? 'underline-offset-4 group-hover:underline' : ''}`}
        >
          {name}
        </span>
        <StatusPill status={c.status} label={status.label} kind={status.kind} />
      </span>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-subhead text-sm text-charcoal">Sent {shortDate(c.createdAt)}</span>
        {c.city && <Tag>{c.city}</Tag>}
      </span>
    </span>
  )
  return (
    <li data-kit="list-row" className="flex flex-wrap items-center gap-x-4 gap-y-2 pr-4 md:pr-5">
      {c.listingUrl ? (
        <Link
          href={c.listingUrl}
          className={`group flex min-h-14 min-w-0 flex-1 basis-48 items-center gap-4 py-4 pl-4 md:pl-5 ${FOCUS_RING}`}
        >
          {words}
          <ChevronRight className="size-4 shrink-0 text-ink" aria-hidden="true" />
        </Link>
      ) : (
        <div className="flex min-h-14 min-w-0 flex-1 basis-48 items-center gap-4 py-4 pl-4 md:pl-5">{words}</div>
      )}
      {canWithdraw && (
        <div className="pb-4 pl-4 md:pb-0 md:pl-0">
          <ClaimWithdrawButton claimId={c.id} newLook itemName={name} />
        </div>
      )}
    </li>
  )
}
