import Link from 'next/link'
import { ExternalLink } from 'lucide-react'

import { GetListedEmptyState } from '@/components/dashboard/GetListedEmptyState'
import { ListRow, ListRows } from '@/components/signed-in/kit/ListRow'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill } from '@/components/signed-in/kit/StatusPill'
import { BTN_SECONDARY, PAGE, shortDate } from '@/components/signed-in/member/look'
import { statusLabel } from '@/lib/dashboard/home'

export interface OwnerPageRow {
  id: string
  name: string
  status: string | null
  city: string | null
  publicUrl: string | null
  savedAt: string | null
}

/**
 * Ticket 422: My Pages on the List template. Shown only while
 * FEATURE_SIGNED_IN_REFRESH is on; the page keeps today's markup otherwise.
 * The raw status word ("published") gives way to a StatusPill in the header's
 * words ("Live", "In Review", "Draft"). Both row actions are secondary (rule 11).
 */
export function PagesView({ pages, claimsInReview }: { pages: OwnerPageRow[]; claimsInReview: string[] }) {
  return (
    <div className={PAGE} data-testid="owner-pages">
      <PageHeader eyebrow="My Business" title="My Pages" sub="Your business pages on The BLACQList." />
      {pages.length === 0 ? (
        <GetListedEmptyState claimsInReview={claimsInReview} fresh />
      ) : (
        <ListRows label="My Pages">
          {pages.map((p) => {
            const status = p.status ?? 'draft'
            const sub = [p.city, p.savedAt ? `Saved ${shortDate(p.savedAt)}` : null].filter(Boolean).join(' · ')
            return (
              <ListRow
                key={p.id}
                title={p.name}
                sub={sub || undefined}
                badge={<StatusPill status={status} label={statusLabel(p.status)} />}
                actions={
                  <>
                    {p.publicUrl && (
                      <Link
                        href={p.publicUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`View Public Page: ${p.name}`}
                        className={BTN_SECONDARY}
                      >
                        View Public Page
                        <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
                      </Link>
                    )}
                    <Link
                      href={`/dashboard/pages/${p.id}/edit`}
                      aria-label={`Edit ${p.name}`}
                      className={BTN_SECONDARY}
                    >
                      Edit
                    </Link>
                  </>
                }
              />
            )
          })}
        </ListRows>
      )}
    </div>
  )
}
