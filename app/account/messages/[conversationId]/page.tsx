import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { isFeatureEnabled } from '@/lib/env'
import { listInbox, loadThread, ownsAnyPage } from '@/lib/messaging/loaders'
import { isUuid } from '@/lib/messaging/rules'
import { CUSTOMER_INBOX_PATH, OWNER_INBOX_PATH } from '@/lib/messaging/constants'
import { ThreadView } from '@/components/messaging/ThreadView'
import { MessagesView } from '@/components/signed-in/inbox/MessagesView'

export const metadata: Metadata = { title: 'Conversation' }

interface Props {
  params: Promise<{ conversationId: string }>
}

export default async function CustomerThreadPage({ params }: Props) {
  if (!isFeatureEnabled('messaging')) notFound()
  const { conversationId } = await params
  if (!isUuid(conversationId)) notFound()

  const [supabase, user] = await Promise.all([createClient(), getRequestUser()])
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(`${CUSTOMER_INBOX_PATH}/${conversationId}`)}`)

  const [thread, ownsPages] = await Promise.all([
    loadThread(supabase, conversationId, user.id),
    ownsAnyPage(supabase, user.id),
  ])
  if (!thread) notFound()
  // A page owner reads every thread, both sides, in the dashboard inbox.
  if (ownsPages) redirect(`${OWNER_INBOX_PATH}/${conversationId}`)

  // Ticket 420: the Inbox template, with the list beside the thread from
  // 1024px. Only while FEATURE_SIGNED_IN_REFRESH is on.
  if (isFeatureEnabled('signedInRefresh')) {
    const { items, error } = await listInbox(supabase, user.id, 'businesses', null)
    return (
      <main>
        <MessagesView items={items} error={Boolean(error)} thread={thread} />
      </main>
    )
  }

  return (
    <main>
      <div className="max-w-[960px] mx-auto">
        <ThreadView thread={thread} backHref={CUSTOMER_INBOX_PATH} backLabel="All Messages" />
      </div>
    </main>
  )
}
