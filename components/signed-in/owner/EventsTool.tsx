import Link from 'next/link'
import { ExternalLink, Plus } from 'lucide-react'

import { EventUnpublishButton } from '@/components/dashboard/EventUnpublishButton'
import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { ListRow, ListRows } from '@/components/signed-in/kit/ListRow'
import { Notice } from '@/components/signed-in/kit/Notice'
import { StatusPill } from '@/components/signed-in/kit/StatusPill'
import { BTN_PRIMARY, BTN_SECONDARY, TEXT_LINK } from '@/components/signed-in/member/look'
import { ToolPage, type ToolPageListing } from '@/components/signed-in/owner/ToolPage'
import { isEventOver } from '@/lib/events/eventOver'
import { ownerEventStatusLabel, type OwnerEventRow } from '@/lib/events/ownerEvents'

/**
 * Ticket 423: a business page's Events tool (ticket 106) in the ToolPage
 * frame. New Event is the page's one Primary, in the header. Rows carry a
 * StatusPill and secondary View and Edit; past events fold under a
 * disclosure. The gate states are notes, never gold.
 */
export function EventsTool({
  page,
  allowance,
  canStart,
  lockedLine,
  growthHref,
  quotaFailed,
  atLimit,
  failed,
  upcoming,
  past,
}: {
  page: ToolPageListing
  allowance: string | null
  canStart: boolean
  /** Shown when the plan has no events; with growthHref, a link to the plan. */
  lockedLine: string | null
  growthHref: string | null
  quotaFailed: boolean
  atLimit: boolean
  failed: boolean
  upcoming: OwnerEventRow[]
  past: OwnerEventRow[]
}) {
  const none = upcoming.length === 0 && past.length === 0
  return (
    <ToolPage
      page={page}
      tool="events"
      title="Events"
      sub={allowance ?? 'Events this page hosts. Each one leaves the site on its own after it ends.'}
      actions={
        canStart && (
          <Link href={`/dashboard/pages/${page.id}/events/new`} className={BTN_PRIMARY}>
            <Plus className="size-4" aria-hidden="true" />
            New Event
          </Link>
        )
      }
    >
      {lockedLine && (
        <Notice
          action={
            growthHref && (
              <Link href={growthHref} className={TEXT_LINK}>
                See the Growth Plan
              </Link>
            )
          }
        >
          {lockedLine}
        </Notice>
      )}
      {quotaFailed && (
        <Notice tone="problem">
          We couldn&rsquo;t check your event allowance right now. Refresh the page to try again.
        </Notice>
      )}
      {atLimit && (
        <Notice>
          You&rsquo;re at your plan&rsquo;s limit. You can still start a draft. Unpublish an event
          to send a new one for review.
        </Notice>
      )}
      {failed ? (
        <Notice
          tone="problem"
          action={
            <Link href={`/dashboard/pages/${page.id}/events`} className={BTN_SECONDARY}>
              Try Again
            </Link>
          }
        >
          We couldn&rsquo;t load your events.
        </Notice>
      ) : none ? (
        <EmptyState
          title="No Events Yet"
          body="Events you start here show on this page once they are live, and leave the site on their own after they end."
        />
      ) : (
        <>
          <section aria-labelledby="upcoming-events" className="grid gap-3">
            <h2
              id="upcoming-events"
              className="font-headline text-[20px] font-medium leading-[1.25] text-ink"
            >
              Upcoming
            </h2>
            {upcoming.length === 0 ? (
              <p className="font-body text-base text-charcoal">No upcoming events.</p>
            ) : (
              <EventRows rows={upcoming} />
            )}
          </section>
          {past.length > 0 && (
            <details>
              <summary className="flex min-h-12 cursor-pointer items-center font-subhead text-base font-semibold text-ink">
                Past Events · {past.length}
              </summary>
              <div className="mt-3">
                <EventRows rows={past} past />
              </div>
            </details>
          )}
        </>
      )}
    </ToolPage>
  )
}

/** ownerEventStatusLabel is sentence case for the old tab; labels here are Title Case. */
const title = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase())

function formatWhen(iso: string | null): string {
  if (!iso) return 'Date Not Set'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Date Not Set'
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
}

function EventRows({ rows, past = false }: { rows: OwnerEventRow[]; past?: boolean }) {
  return (
    <ListRows label={past ? 'Past Events' : 'Upcoming Events'}>
      {rows.map((e) => {
        const over = past || isEventOver(e.startsAt, e.endsAt)
        return (
          <ListRow
            key={e.id}
            title={e.name}
            sub={formatWhen(e.startsAt)}
            badge={<StatusPill status={e.status} label={title(ownerEventStatusLabel(e.status, over))} />}
            actions={
              <>
                {e.status === 'published' && (
                  <Link
                    href={e.publicUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`View ${e.name}`}
                    className={BTN_SECONDARY}
                  >
                    View
                    <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
                  </Link>
                )}
                {e.status === 'published' && !over && (
                  <EventUnpublishButton eventId={e.id} eventName={e.name} />
                )}
                <Link
                  href={`/dashboard/pages/${e.id}/edit`}
                  aria-label={`Edit ${e.name}`}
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
  )
}
