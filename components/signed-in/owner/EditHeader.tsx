import Link from 'next/link'
import type { ReactNode } from 'react'
import { ExternalLink } from 'lucide-react'

import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill } from '@/components/signed-in/kit/StatusPill'
import { BTN_SECONDARY } from '@/components/signed-in/member/look'
import { statusLabel } from '@/lib/dashboard/home'

/**
 * Ticket 423: the page editor's header in the ToolPage frame. Back goes to My
 * Pages; the title is the page's name; under it, the status as a pill and the
 * kind or city. Share and View are secondary: the editor's sections carry
 * their own saves (rule 11). Flag off, the editor keeps today's header.
 */
export function EditHeader({
  page,
  kind,
  viewHref,
  share,
  note,
}: {
  page: { name: string; status: string }
  /** "Event", "Job" or the city's name. */
  kind?: string | null
  viewHref: string | null
  /** The Share button, already built by the caller (a client component). */
  share?: ReactNode
  /** A line under the header, like the owner-manages line. */
  note?: ReactNode
}) {
  const live = page.status === 'published'
  return (
    <>
      <PageHeader
        title={page.name}
        back={{ href: '/dashboard/pages', label: 'My Pages' }}
        sub={
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            <StatusPill status={page.status} label={statusLabel(page.status)} />
            {kind && <span>{kind}</span>}
          </span>
        }
        actions={
          (share || viewHref) && (
            <>
              {share}
              {viewHref && (
                <Link href={viewHref} target="_blank" rel="noopener noreferrer" className={BTN_SECONDARY}>
                  {live ? 'View Live Page' : 'Preview'}
                  <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
                </Link>
              )}
            </>
          )
        }
      />
      {note && <p className="font-body text-base text-charcoal">{note}</p>}
    </>
  )
}
