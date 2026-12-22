import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { requireOwner } from '@/lib/dashboard/guard'
import { isFeatureEnabled } from '@/lib/env'
import { listBlockedCustomers, listSavedReplies, loadInboxSettings } from '@/lib/messaging/loaders'
import { OWNER_INBOX_PATH } from '@/lib/messaging/constants'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { InboxSettingsView } from '@/components/signed-in/inbox/InboxSettingsView'

export const metadata: Metadata = { title: 'Inbox Settings | Dashboard' }

/**
 * Inbox settings (owner-experience round 2): one switch per page, job and
 * event postings (part H: a posting linked to one of your pages follows that
 * page's switch; an unlinked one has its own), saved replies, and the people
 * blocked from messaging any of them. The edit page's main-button section
 * shows the same switch for that one page.
 */
export default async function InboxSettingsPage() {
  if (!isFeatureEnabled('messaging')) notFound()
  const owner = await requireOwner()
  const supabase = await createClient()

  const [settings, blocked, saved] = await Promise.all([
    loadInboxSettings(supabase, owner.user.id),
    listBlockedCustomers(supabase, owner.user.id),
    listSavedReplies(supabase, owner.user.id),
  ])
  const pages = settings?.pages ?? []
  const postings = settings?.postings ?? []

  // Ticket 420: the Forms template.
  return (
    <div className="flex max-w-[720px] flex-col gap-6" data-testid="inbox-settings-view">
      <PageHeader
        title="Inbox Settings"
        sub="Choose which pages and postings take new messages, and keep replies you send often."
        back={{ href: OWNER_INBOX_PATH, label: 'Back to Messages' }}
      />
      <InboxSettingsView
        pages={pages}
        postings={postings}
        failed={!settings}
        blocked={blocked.map((b) => ({ userId: b.userId, displayName: b.displayName }))}
        saved={saved}
      />
    </div>
  )
}
