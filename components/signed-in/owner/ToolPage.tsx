import Link from 'next/link'
import type { ReactNode } from 'react'

import { Notice } from '@/components/signed-in/kit/Notice'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { PAGE, TEXT_LINK } from '@/components/signed-in/member/look'

/**
 * Ticket 423 (Signed-In Refresh): the frame every owner page tool sits in
 * while FEATURE_SIGNED_IN_REFRESH is on. The header goes back to the page's
 * editor under the page's name (board v3, "Special Hours"), then the tool's
 * title and one sentence. A page that isn't live yet gets one note saying
 * what won't show. The tool's own cards follow, each with one Primary (rule 11).
 *
 * Flag off, the tool pages keep today's markup; nothing here renders.
 */
export interface ToolPageListing {
  id: string
  name: string
  status?: string | null
}

export function ToolPage({
  page,
  tool,
  title,
  sub,
  hidden,
  actions,
  back,
  children,
}: {
  page: ToolPageListing
  /** Names the tool for tests and the walk: data-tool="special-hours". */
  tool: string
  title: string
  sub?: ReactNode
  /** What won't show while the page isn't live ("These", "Your team"). Omit for no note. */
  hidden?: string
  actions?: ReactNode
  /** Defaults to the page's editor, under the page's name. */
  back?: { href: string; label: string }
  children: ReactNode
}) {
  const unpublished = hidden && page.status != null && page.status !== 'published'
  return (
    <div className={PAGE} data-testid="tool-page" data-tool={tool}>
      <PageHeader
        title={title}
        sub={sub}
        actions={actions}
        back={back ?? { href: `/dashboard/pages/${page.id}/edit`, label: page.name }}
      />
      {unpublished && (
        <Notice
          action={
            <Link href={`/dashboard/pages/${page.id}/edit`} className={TEXT_LINK}>
              Finish Your Page
            </Link>
          }
        >
          Your page isn&rsquo;t live yet. {hidden} won&rsquo;t show until it is.
        </Notice>
      )}
      {children}
    </div>
  )
}

/** A job or event page opening a business-only tool, or a load that failed. */
export function ToolNote({ children, problem = false }: { children: ReactNode; problem?: boolean }) {
  return <Notice tone={problem ? 'problem' : 'note'}>{children}</Notice>
}
