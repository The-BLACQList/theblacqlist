import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { isFeatureEnabled } from '@/lib/env'
import { listInbox, ownsAnyPage } from '@/lib/messaging/loaders'
import { CUSTOMER_INBOX_PATH, OWNER_INBOX_PATH } from '@/lib/messaging/constants'
import { MessagesView } from '@/components/signed-in/inbox/MessagesView'

export const metadata: Metadata = { title: 'Messages' }

export default async function CustomerMessagesPage() {
  if (!isFeatureEnabled('messaging')) notFound()

  const [supabase, user] = await Promise.all([createClient(), getRequestUser()])
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(CUSTOMER_INBOX_PATH)}`)

  // One inbox: a page owner's conversations with businesses are in the
  // dashboard inbox's Businesses tab, next to their customers.
  if (await ownsAnyPage(supabase, user.id)) redirect(`${OWNER_INBOX_PATH}?tab=businesses`)

  const { items, error } = await listInbox(supabase, user.id, 'businesses', null)

  // Ticket 420: the Inbox template.
  return (
    <main>
      <MessagesView items={items} error={Boolean(error)} />
    </main>
  )
}
