import Link from 'next/link'

import { actionName } from '@/components/account/refresh/look'
import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { FilterTabs } from '@/components/signed-in/kit/FilterTabs'
import { ListRows } from '@/components/signed-in/kit/ListRow'
import { Notice } from '@/components/signed-in/kit/Notice'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatTile } from '@/components/signed-in/kit/StatTile'
import { StatusPill, type StatusKind } from '@/components/signed-in/kit/StatusPill'
import { Tag } from '@/components/signed-in/kit/Tag'
import { ReceiptImageButton } from '@/components/spend/ReceiptImageButton'
import { UnlistedInvite } from '@/components/spend/UnlistedInvite'
import { ReceiptsLoadError } from '@/app/account/receipts/ReceiptsLoadError'
import { countedReceiptHref } from '@/lib/spend/counted-receipt'
import { pendingReviewLine, receiptPrivacyNote } from '@/lib/spend/owner-receipts'
import { formatDollarsExact } from '@/lib/spend/personal-spend'
import { unlistedWait, unlistedWaitLine, type UnlistedWait } from '@/lib/spend/unlisted'
import { CONNECTION_LABEL } from '@/lib/spend/your-line'
import { supportShareHref } from '@/lib/share/supportCard'

import { BTN_PRIMARY, BTN_SECONDARY, PAGE, TEXT_LINK, shortDate } from './look'
import { ThinNote } from './ThinNote'

/** One receipt, as the page already maps it for ReceiptListRow. */
export interface MemberReceipt {
  id: string
  businessName: string
  isMatched: boolean
  category: string | null
  amountCents: number
  /** The day on the receipt, YYYY-MM-DD. */
  purchaseDate: string
  status: string
  filePath: string | null
  rejectionReason: string | null
  createdAt: string
  lineHref: string | null
}

export type ReceiptsShow = 'all' | 'counted' | 'waiting' | 'fix'

const BASE = '/account/receipts'
const NEW = '/account/receipts/new'

export function receiptsShow(v: string | string[] | undefined): ReceiptsShow {
  return v === 'counted' || v === 'waiting' || v === 'fix' ? v : 'all'
}

type Bucket = Exclude<ReceiptsShow, 'all'> | 'stopped' | 'other'

/** Which chip a receipt sits under. An unlisted one past its wait is no longer waiting. */
function bucket(r: MemberReceipt, wait: UnlistedWait | null): Bucket {
  if (r.status === 'approved') return 'counted'
  if (r.status === 'rejected') return 'fix'
  if (r.status === 'pending_review') return wait === 'stopped' ? 'stopped' : 'waiting'
  return 'other'
}

/** The pill: Title Case words in the four kinds (rule 35). */
const PILL: Record<Bucket, { label: string; kind: StatusKind } | null> = {
  counted: { label: 'Counted', kind: 'done' },
  waiting: { label: 'Waiting', kind: 'waiting' },
  fix: { label: 'Needs a Fix', kind: 'no' },
  stopped: { label: 'Not Counted', kind: 'no' },
  other: null,
}

/** "Dec 14" for a receipt day, read as UTC so it never shifts. */
function receiptDay(day: string, now: Date): string {
  const iso = `${day}T00:00:00Z`
  return Number.isNaN(new Date(iso).getTime()) ? day : shortDate(iso, now)
}

/**
 * Ticket 419: My Receipts on the List template. Shown only while
 * FEATURE_SIGNED_IN_REFRESH is on; the page keeps today's markup otherwise.
 * Every row keeps today's actions (Fix and Resend, View Receipt, the
 * Collective line, See It Counted, Share, Edit) and today's lines.
 */
export function ReceiptsView({
  receipts,
  show,
  loadFailed = false,
  banner = null,
  ownerReview,
  origin,
  now = new Date(),
}: {
  receipts: MemberReceipt[]
  show: ReceiptsShow
  loadFailed?: boolean
  /** After a save: which one, and the receipt's line on The Collective when it has one. */
  banner?: { kind: 'submitted' | 'updated'; lineHref: string | null } | null
  ownerReview: boolean
  origin?: string
  now?: Date
}) {
  const rows = receipts.map((r) => {
    const wait = r.isMatched ? null : unlistedWait({ listing_id: null, status: r.status, created_at: r.createdAt }, now)
    return { r, wait, b: bucket(r, wait) }
  })
  const empty = !loadFailed && receipts.length === 0

  const header = (
    <PageHeader
      eyebrow="My Account"
      title="My Receipts"
      sub="Your purchases at businesses on The BLACQList, and the spend they add to The Collective."
      actions={
        empty ? undefined : (
          <Link href={NEW} className={BTN_PRIMARY}>
            Add a Receipt
          </Link>
        )
      }
    />
  )

  const notice = banner && (
    <div role="status">
      <Notice
        title={banner.kind === 'submitted' ? 'Receipt Added' : 'Changes Saved'}
        action={
          banner.lineHref ? (
            <Link href={banner.lineHref} className={BTN_SECONDARY}>
              {CONNECTION_LABEL}
            </Link>
          ) : undefined
        }
      >
        {pendingReviewLine(ownerReview)}
      </Notice>
    </div>
  )

  const privacy = (
    <p className="font-subhead text-sm text-charcoal" data-testid="receipts-privacy">
      {receiptPrivacyNote(ownerReview)}
    </p>
  )

  if (loadFailed) {
    return (
      <div className={PAGE} data-testid="receipts-view">
        {header}
        {notice}
        <div className="rounded-2xl border border-[#E7E6EB] bg-white">
          <ReceiptsLoadError />
        </div>
        {privacy}
      </div>
    )
  }

  if (empty) {
    return (
      <div className={PAGE} data-testid="receipts-view">
        {header}
        {notice}
        <EmptyState
          title="No Receipts Yet"
          body="Shop at a business on the list, add the receipt, and your spend joins the map."
          actions={
            <>
              <Link href={NEW} className={BTN_PRIMARY}>
                Add Your First Receipt
              </Link>
              <Link href="/flow-map" className={TEXT_LINK}>
                See The Collective
              </Link>
            </>
          }
        />
        {privacy}
      </div>
    )
  }

  const count = (b: Bucket) => rows.filter((x) => x.b === b).length
  const shown = show === 'all' ? rows : rows.filter((x) => x.b === show)
  const current = show === 'all' ? BASE : `${BASE}?show=${show}`
  const total = receipts.reduce((sum, r) => (r.status === 'approved' ? sum + r.amountCents : sum), 0)

  return (
    <div className={PAGE} data-testid="receipts-view">
      {header}
      {notice}
      {total > 0 && (
        <div className="max-w-xs">
          <StatTile label="Counted so Far" value={formatDollarsExact(total)} />
        </div>
      )}
      <FilterTabs
        label="Show Receipts"
        all={{ label: 'All', href: BASE, count: receipts.length }}
        tabs={[
          { label: 'Counted', href: `${BASE}?show=counted`, count: count('counted') },
          { label: 'Waiting', href: `${BASE}?show=waiting`, count: count('waiting') },
          { label: 'Needs a Fix', href: `${BASE}?show=fix`, count: count('fix') },
        ]}
        current={current}
      />
      {shown.length === 0 ? (
        <EmptyState
          compact
          title={show === 'counted' ? 'Nothing Counted Yet' : show === 'waiting' ? 'Nothing Waiting' : 'Nothing to Fix'}
          body={
            show === 'counted'
              ? 'A receipt counts once it is approved, and shows here.'
              : show === 'waiting'
                ? 'New receipts show here while they wait for review.'
                : 'A receipt that needs a change before it counts shows here.'
          }
          actions={
            <Link href={BASE} className={TEXT_LINK}>
              See All Receipts
            </Link>
          }
        />
      ) : (
        <ListRows label="Your Receipts">
          {shown.map(({ r, wait, b }) => (
            <ReceiptRow key={r.id} r={r} wait={wait} b={b} ownerReview={ownerReview} origin={origin} now={now} />
          ))}
        </ListRows>
      )}
      {show === 'all' && receipts.length === 1 && (
        <ThinNote text="One receipt so far." href={NEW} label="Add Another Receipt" />
      )}
      {privacy}
    </div>
  )
}

function ReceiptRow({
  r,
  wait,
  b,
  ownerReview,
  origin,
  now,
}: {
  r: MemberReceipt
  wait: UnlistedWait | null
  b: Bucket
  ownerReview: boolean
  origin?: string
  now: Date
}) {
  const pill = PILL[b]
  const needsFix = b === 'fix'
  const counted = b === 'counted'
  const waiting = r.status === 'pending_review'
  const canEdit = waiting && wait !== 'stopped'
  const share = r.isMatched && (counted || waiting)
  const hasActions = needsFix || !!r.filePath || !!r.lineHref || counted || share || canEdit

  return (
    <li data-kit="list-row" className="flex flex-col gap-2 px-4 py-4 md:px-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="flex min-w-0 flex-[1_1_12rem] flex-col gap-1">
          <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <span className="min-w-0 break-words font-subhead text-base font-semibold text-ink">{r.businessName}</span>
            {pill && <StatusPill status={r.status} label={pill.label} kind={pill.kind} />}
          </span>
          <span className="flex flex-wrap items-center gap-2 font-subhead text-sm text-charcoal">
            <time dateTime={r.purchaseDate}>{receiptDay(r.purchaseDate, now)}</time>
            {!r.isMatched ? <Tag>Not on the List Yet</Tag> : r.category ? <Tag>{r.category}</Tag> : null}
          </span>
        </div>
        <span className="shrink-0 font-subhead text-base font-semibold text-ink tabular-nums max-[359px]:w-full">
          {formatDollarsExact(r.amountCents)}
        </span>
      </div>

      {wait ? (
        <p className="font-body text-base text-charcoal">{unlistedWaitLine(wait, r.businessName)}</p>
      ) : (
        waiting && <p className="font-body text-base text-charcoal">{pendingReviewLine(ownerReview)}</p>
      )}

      {needsFix && (
        <p className="font-body text-base text-ink">
          <span className="font-semibold">What to Fix:</span>{' '}
          {r.rejectionReason ?? 'Check the amount, date and photo, then send it back.'}
        </p>
      )}

      {!r.isMatched && wait !== 'stopped' && <UnlistedInvite origin={origin} businessName={r.businessName} />}

      {hasActions && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {needsFix && (
            <Link
              href={`/account/receipts/${r.id}/edit`}
              aria-label={actionName('Fix and Resend', r.businessName)}
              className={BTN_SECONDARY}
            >
              Fix and Resend
            </Link>
          )}
          {r.filePath && <ReceiptImageButton receiptId={r.id} filePath={r.filePath} businessLabel={r.businessName} />}
          {r.lineHref && (
            <Link href={r.lineHref} aria-label={actionName(CONNECTION_LABEL, r.businessName)} className={TEXT_LINK}>
              {CONNECTION_LABEL}
            </Link>
          )}
          {counted && (
            <Link href={countedReceiptHref(r.id)} aria-label={actionName('See It Counted', r.businessName)} className={TEXT_LINK}>
              See It Counted
            </Link>
          )}
          {share && (
            <Link
              href={supportShareHref(r.id)}
              aria-label={actionName(counted ? 'Share Post' : 'Share', r.businessName)}
              className={TEXT_LINK}
            >
              {counted ? 'Share Post' : 'Share'}
            </Link>
          )}
          {canEdit && (
            <Link href={`/account/receipts/${r.id}/edit`} aria-label={actionName('Edit', r.businessName)} className={TEXT_LINK}>
              Edit
            </Link>
          )}
        </div>
      )}
    </li>
  )
}
