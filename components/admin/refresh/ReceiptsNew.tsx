import Link from 'next/link'

import { AdminEmpty, AdminTabs } from '@/components/admin/AdminKit'
import { TEXT_LINK } from '@/components/admin/refresh/buttons'
import { TO_REVIEW } from '@/components/admin/refresh/ClaimsNew'
import { DECIDE_KEYS, MOVE_KEYS, QueueBar, QueueList } from '@/components/admin/refresh/QueueList'
import { ReceiptQueue } from '@/components/admin/refresh/ReceiptQueue'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { readAll } from '@/lib/admin/analyticsCounts'
import {
  firstReceipts,
  RECEIPT_TAB_WORDS,
  receiptTabHref,
  receiptTags,
  type ReceiptItem,
} from '@/lib/admin/receiptFacts'
import { ADMIN_RECEIPT_TABS, type AdminReceiptTab } from '@/lib/admin/receiptReviewResult'
import { tabCounts } from '@/lib/admin/tabCounts'
import { isFeatureEnabled } from '@/lib/env'
import { ADMIN_FALLBACK_DAYS, needsAdminReview } from '@/lib/spend/owner-receipts'
import { addListingHref, UNLISTED_WAIT_DAYS } from '@/lib/spend/unlisted'
import { createServiceClient } from '@/lib/supabase/server'

const FIELDS =
  'id, user_id, raw_business_name, amount_cents, purchase_date, status, file_path, notes, created_at, rejection_reason, listing_id, verified_by_role, listings(name, owner_user_id)'

const money = (cents: number) =>
  (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })

/** "Dec 15", with the year once it is not this one. */
function day(iso: string, now: Date) {
  // A bare date is read at noon, so it never slips to the day before.
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  })
}

/** Ticket 428 (T07): the receipts, with the photo beside the list. */
export async function ReceiptsNew({ tab }: { tab: AdminReceiptTab }) {
  const db = createServiceClient()
  const now = new Date()
  const ownerReview = isFeatureEnabled('ownerReceiptReview')

  const needsAdmin = async () => {
    const { data } = await db
      .from('receipt_uploads')
      .select(FIELDS)
      .eq('status', 'pending_review')
      .not('listing_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(500)
    return (data ?? []).filter(
      (r) => !ownerReview || needsAdminReview(r, r.listings?.owner_user_id ?? null, now)
    )
  }
  const tabRows = async () => {
    let query = db
      .from('receipt_uploads')
      .select(FIELDS)
      .order('created_at', { ascending: false })
      .limit(100)
    if (tab === 'waiting') query = query.eq('status', 'pending_review').is('listing_id', null)
    else if (tab !== 'all') query = query.eq('status', tab)
    return (await query).data ?? []
  }
  const head = () => db.from('receipt_uploads').select('id', { count: 'exact', head: true })
  const others = ADMIN_RECEIPT_TABS.filter((t) => t !== 'needs_admin')

  const [mine, rest, counts] = await Promise.all([
    needsAdmin(),
    tab === 'needs_admin' ? null : tabRows(),
    tabCounts(others, (t) =>
      t === 'all'
        ? head()
        : t === 'waiting'
          ? head().eq('status', 'pending_review').is('listing_id', null)
          : head().eq('status', t)
    ),
  ])
  const receipts = rest ?? mine

  const members = [...new Set(receipts.map((r) => r.user_id))]
  const groups = Array.from({ length: Math.ceil(members.length / 100) }, (_, i) =>
    members.slice(i * 100, (i + 1) * 100)
  )
  const [names, past] = await Promise.all([
    Promise.all(groups.map((ids) => db.from('profiles').select('id, display_name').in('id', ids))),
    Promise.all(
      groups.map((ids) =>
        readAll((from, to) =>
          db
            .from('receipt_uploads')
            .select('id, user_id, listing_id, created_at')
            .in('user_id', ids)
            .not('listing_id', 'is', null)
            .order('id')
            .range(from, to)
        )
      )
    ),
  ])
  const nameOf = new Map(names.flatMap((n) => n.data ?? []).map((p) => [p.id, p.display_name]))
  const firsts = firstReceipts(past.flat())

  const items: ReceiptItem[] = receipts.map((r) => ({
    id: r.id,
    place: r.listings?.name ?? r.raw_business_name ?? 'Unknown Place',
    amount: money(r.amount_cents),
    bought: day(r.purchase_date, now),
    sent: day(r.created_at, now),
    // A display name only. An email never shows here.
    member: nameOf.get(r.user_id)?.trim() || 'a Member',
    tags: receiptTags(r, r.listings, now),
    file: !r.file_path ? null : r.file_path.toLowerCase().endsWith('.pdf') ? 'pdf' : 'photo',
    status: r.status,
    listed: Boolean(r.listings),
    addHref: !r.listings && r.raw_business_name ? addListingHref(r.raw_business_name) : null,
    note: r.notes,
    reason: r.rejection_reason,
    first: firsts.has(r.id),
  }))
  const waiting = tab === 'needs_admin' || tab === 'waiting' || tab === 'pending_review'

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={TO_REVIEW}
        title="Receipts"
        sub={
          tab === 'waiting'
            ? `These places aren't on The BLACQList, so their receipts can't be counted. Each one waits up to ${UNLISTED_WAIT_DAYS} days for the member to link it to a listed place.`
            : ownerReview && tab === 'needs_admin'
              ? `Receipts for places with no owner yet, and ones an owner hasn't checked in ${ADMIN_FALLBACK_DAYS} days. Approve the ones that match a place on The BLACQList.`
              : 'Receipts members sent for The Collective. Approve the ones that match a place on The BLACQList.'
        }
        actions={
          <Link href="/admin/receipts/unlisted" className={TEXT_LINK}>
            Not on the List
          </Link>
        }
      />
      <QueueBar
        hints={waiting ? DECIDE_KEYS : MOVE_KEYS}
        tabs={
          <AdminTabs
            label="Receipt Status"
            current={receiptTabHref(tab)}
            tabs={ADMIN_RECEIPT_TABS.map((t) => ({
              label: RECEIPT_TAB_WORDS[t],
              href: receiptTabHref(t),
              count: t === 'needs_admin' ? mine.length : counts[t],
            }))}
          />
        }
      />
      {items.length === 0 ? (
        <QueueList>
          <AdminEmpty
            title={
              tab === 'needs_admin'
                ? 'No Receipts Waiting'
                : tab === 'all'
                  ? 'No Receipts Yet'
                  : tab === 'pending_review'
                    ? 'No Pending Receipts'
                    : tab === 'waiting'
                      ? 'No Receipts Waiting for a Business'
                      : `No ${RECEIPT_TAB_WORDS[tab]} Receipts`
            }
            plain=""
            body={
              tab === 'needs_admin'
                ? 'New receipts show here when they need an admin to check them.'
                : undefined
            }
          />
        </QueueList>
      ) : (
        <ReceiptQueue
          key={tab}
          items={items}
          caption={`${RECEIPT_TAB_WORDS[tab]} Receipts, Newest First`}
          back={`Receipts · ${items.length} ${waiting ? 'Waiting' : RECEIPT_TAB_WORDS[tab]}`}
        />
      )}
    </div>
  )
}
