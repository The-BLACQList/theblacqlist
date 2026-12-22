import Link from 'next/link'

import { AdminEmpty, AdminPager, AdminTable, AdminTabs } from '@/components/admin/AdminKit'
import { ROW_ACTION } from '@/components/admin/refresh/buttons'
import { OPEN_KEYS, QueueBar, QueueList } from '@/components/admin/refresh/QueueList'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { statusWord } from '@/components/signed-in/kit/StatusPill'
import { Tag } from '@/components/signed-in/kit/Tag'
import { claimProof, proofWords, waitingTag, waitingWords } from '@/lib/admin/queueFacts'
import { tabCounts } from '@/lib/admin/tabCounts'
import { resolveUserLabels, UNKNOWN_USER_LABEL } from '@/lib/admin/userLabel'
import { createServiceClient } from '@/lib/supabase/server'

export const TO_REVIEW = 'Admin · To Review'
export const PER_PAGE = 25

export function shortDate(iso: string | null | undefined): string {
  return iso
    ? new Date(iso).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'America/New_York',
      })
    : '—'
}

const TABS = ['pending', 'under_review', 'approved', 'rejected', 'withdrawn'] as const
const ROLES: Record<string, string> = {
  owner: 'Owner',
  manager: 'Manager',
  authorized_agent: 'Authorized Agent',
}
export const roleWord = (role: string | null) => (role ? (ROLES[role] ?? statusWord(role)) : null)

/** Ticket 428: the claims queue. The place leads, the proof is on every row. */
export async function ClaimsNew(props: { status: string; page: number }) {
  const status = TABS.find((t) => t === props.status) ?? 'pending'
  const page = props.page || 1
  const db = createServiceClient()
  const waiting = status === 'pending' || status === 'under_review'
  const from = (page - 1) * PER_PAGE
  const [{ data: claims, count }, counts] = await Promise.all([
    db
      .from('claims')
      .select(
        'id, role_at_business, verification_email, verification_phone, verification_doc_paths, submitted_at, created_at, reviewed_at, claimant_user_id, listings!claims_listing_id_fkey(name, listing_details_business(website_url))',
        { count: 'exact' }
      )
      .eq('status', status)
      .order(waiting ? 'submitted_at' : 'reviewed_at', { ascending: waiting, nullsFirst: false })
      .range(from, from + PER_PAGE - 1),
    tabCounts(TABS, (s) =>
      db.from('claims').select('id', { count: 'exact', head: true }).eq('status', s)
    ),
  ])
  const labels = await resolveUserLabels(
    db,
    (claims ?? []).map((c) => c.claimant_user_id)
  )
  const word = statusWord(status)
  const rows = (claims ?? []).map((c) => {
    const listing = c.listings as {
      name: string
      listing_details_business: { website_url: string | null } | null
    } | null
    const who =
      (c.claimant_user_id && labels[c.claimant_user_id]) ||
      c.verification_email ||
      UNKNOWN_USER_LABEL
    return {
      id: c.id,
      place: listing?.name ?? 'Unknown Place',
      by: [who, roleWord(c.role_at_business)].filter(Boolean).join(' · '),
      proof: proofWords(
        claimProof({
          email: c.verification_email,
          phone: c.verification_phone,
          files: c.verification_doc_paths,
          website: listing?.listing_details_business?.website_url,
        })
      ),
      sent: c.submitted_at ?? c.created_at,
      decided: c.reviewed_at,
    }
  })

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={TO_REVIEW}
        title="Claims"
        sub="People asking to manage a page. Check the proof before you approve."
      />
      <QueueBar
        hints={OPEN_KEYS}
        tabs={
          <AdminTabs
            label="Claim Status"
            current={`/admin/claims?status=${status}`}
            tabs={TABS.map((s) => ({
              label: statusWord(s),
              href: `/admin/claims?status=${s}`,
              count: counts[s],
            }))}
          />
        }
      />
      <QueueList>
        {rows.length === 0 ? (
          <AdminEmpty
            title={status === 'pending' ? 'No Claims Waiting' : `No ${word} Claims`}
            plain=""
            body={
              status === 'pending'
                ? 'New claims show here, oldest first, with the proof each person sent.'
                : undefined
            }
          />
        ) : (
          <AdminTable
            caption={`${word} Claims, ${waiting ? 'Oldest' : 'Newest'} First`}
            rows={rows}
            rowKey={(r) => r.id}
            cardSide
            columns={[
              { key: 'place', head: 'Place', rowHeader: true, cell: (r) => r.place },
              { key: 'by', head: 'Claimed By', cell: (r) => r.by },
              { key: 'proof', head: 'Proof', cell: (r) => r.proof },
              waiting
                ? {
                    key: 'waiting',
                    head: 'Waiting',
                    cell: (r) => waitingWords(r.sent),
                    cardTag: (r) => <Tag>{waitingTag(r.sent)}</Tag>,
                  }
                : { key: 'decided', head: 'Decided', cell: (r) => shortDate(r.decided) },
            ]}
            action={{
              head: 'Action',
              cell: (r) => (
                <Link
                  href={`/admin/claims/${r.id}`}
                  aria-label={`Review ${r.place} Claim`}
                  className={ROW_ACTION}
                >
                  Review
                </Link>
              ),
            }}
            footer={
              <AdminPager
                page={page}
                pages={Math.ceil((count ?? 0) / PER_PAGE)}
                total={count}
                href={(n) => `/admin/claims?status=${status}&page=${n}`}
              />
            }
          />
        )}
      </QueueList>
    </div>
  )
}
