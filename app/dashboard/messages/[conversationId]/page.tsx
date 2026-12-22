import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { requireOwner } from '@/lib/dashboard/guard'
import { isFeatureEnabled } from '@/lib/env'
import { listInbox, listSavedReplies, loadThread } from '@/lib/messaging/loaders'
import { buildQuickReplies, savedRepliesFor } from '@/lib/messaging/quickReplies'
import { isUuid } from '@/lib/messaging/rules'
import { OWNER_INBOX_PATH } from '@/lib/messaging/constants'
import { ThreadView } from '@/components/messaging/ThreadView'
import { OwnerMessagesView } from '@/components/signed-in/inbox/OwnerMessagesView'

export const metadata: Metadata = { title: 'Conversation | Dashboard' }

interface Props {
  params: Promise<{ conversationId: string }>
}

export default async function OwnerThreadPage({ params }: Props) {
  if (!isFeatureEnabled('messaging')) notFound()
  const { conversationId } = await params
  if (!isUuid(conversationId)) notFound()

  const owner = await requireOwner()
  const supabase = await createClient()
  const [thread, saved] = await Promise.all([
    loadThread(supabase, conversationId, owner.user.id),
    listSavedReplies(supabase, owner.user.id),
  ])
  if (!thread) notFound()
  // Both sides live here for a page owner (one inbox): threads on their pages
  // and postings, and threads they started with another business. Back goes
  // to its tab.
  const backHref = thread.inboxTab === 'customers' ? OWNER_INBOX_PATH : `${OWNER_INBOX_PATH}?tab=${thread.inboxTab}`
  // Quick replies are for answering people who wrote to me, not for my own
  // questions to other businesses.
  const replies =
    thread.role === 'owner'
      ? {
          quick: thread.quickReplyContext ? buildQuickReplies(thread.quickReplyContext) : [],
          saved: savedRepliesFor(saved, thread.replyKind),
          kind: thread.replyKind,
        }
      : undefined

  // Ticket 425 (Signed-In Refresh): the thread beside its tab's list, on the
  // Inbox template. Off, the page below is unchanged.
  if (isFeatureEnabled('signedInRefresh')) {
    const inbox = await listInbox(supabase, owner.user.id, thread.inboxTab, null)
    return (
      <OwnerMessagesView
        inbox={{ items: inbox.items, pages: inbox.pages, tabs: inbox.tabs, unread: inbox.unread, error: inbox.error }}
        tab={thread.inboxTab}
        thread={thread}
        replies={replies}
      />
    )
  }

  return (
    <div className="max-w-3xl">
      <ThreadView thread={thread} backHref={backHref} backLabel="All Messages" replies={replies} />
    </div>
  )
}
