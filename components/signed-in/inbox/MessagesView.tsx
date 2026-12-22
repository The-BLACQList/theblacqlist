import Link from 'next/link'
import type { Route } from 'next'
import { ChevronLeft } from 'lucide-react'

import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { Notice } from '@/components/signed-in/kit/Notice'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { BTN_PRIMARY, TEXT_LINK } from '@/components/signed-in/member/look'
import { CUSTOMER_INBOX_PATH } from '@/lib/messaging/constants'
import type { ConversationListItem, Thread } from '@/lib/messaging/loaders'
import { InboxList } from './InboxList'
import { InboxThread } from './InboxThread'

/** The Inbox template is wider than a list page: a 360px list beside the thread. */
export const INBOX_PAGE = 'mx-auto flex max-w-[1080px] flex-col gap-6'

/**
 * Ticket 420 (Signed-In Refresh): /account/messages and one conversation, on
 * the Inbox template. Drawn only while FEATURE_SIGNED_IN_REFRESH is on.
 *
 * From 1024px the list sits beside the thread; below it they stack (W02), and
 * on a conversation the list steps aside so the thread has the screen, with
 * "All Messages" to go back. On /account/messages itself the desktop right
 * column says to choose a conversation rather than open one: opening one
 * would mark it read without the member reading it (build call, not on the
 * board).
 */
export function MessagesView({
  items,
  error,
  thread = null,
}: {
  items: ConversationListItem[]
  error: boolean
  thread?: Thread | null
}) {
  const header = (
    <PageHeader
      eyebrow="My Account"
      title="Messages"
      sub="Conversations with businesses you have messaged from their pages."
    />
  )

  if (!thread && error) {
    return (
      <div className={INBOX_PAGE} data-testid="messages-view">
        {header}
        <Notice tone="problem" alert>
          We couldn&apos;t load your messages. Refresh to try again.
        </Notice>
      </div>
    )
  }

  if (!thread && items.length === 0) {
    return (
      <div className={INBOX_PAGE} data-testid="messages-view">
        {header}
        <EmptyState
          title="No Messages Yet"
          body="When a business has its inbox open, you'll see a Message button on its page. Your conversations show up here."
          actions={
            <Link href={'/discover' as Route} className={BTN_PRIMARY}>
              Find a Place
            </Link>
          }
        />
      </div>
    )
  }

  const showList = !error && items.length > 0
  return (
    <div className={INBOX_PAGE} data-testid="messages-view">
      {header}
      <div
        className={`grid items-start gap-6 ${showList ? 'lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]' : ''}`}
      >
        {showList && (
          <div className={`min-w-0 ${thread ? 'hidden lg:block' : ''}`}>
            <InboxList items={items} basePath={CUSTOMER_INBOX_PATH} selectedId={thread?.id} />
          </div>
        )}
        {thread ? (
          <div className="flex min-w-0 flex-col gap-2">
            <Link href={CUSTOMER_INBOX_PATH as Route} className={`${TEXT_LINK} -ml-1 gap-1 self-start lg:hidden`}>
              <ChevronLeft className="size-4 shrink-0" aria-hidden="true" />
              All Messages
            </Link>
            <InboxThread thread={thread} />
          </div>
        ) : (
          <div
            data-testid="inbox-choose"
            className="hidden min-h-[480px] flex-col items-start justify-center gap-2 rounded-2xl border border-[#E7E6EB] bg-white px-8 py-10 lg:flex"
          >
            <h2 className="font-headline text-[20px] font-medium leading-[1.25] text-ink">Choose a Conversation</h2>
            <p className="max-w-[52ch] font-body text-base text-charcoal">
              Pick one from the list to read it and reply.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
