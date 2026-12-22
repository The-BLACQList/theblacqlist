import Link from 'next/link'
import type { Route } from 'next'
import { Check, ChevronLeft, Settings, X } from 'lucide-react'

import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { FilterTabs } from '@/components/signed-in/kit/FilterTabs'
import { Notice } from '@/components/signed-in/kit/Notice'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { BTN_SECONDARY, TEXT_LINK } from '@/components/signed-in/member/look'
import { OWNER_INBOX_PATH } from '@/lib/messaging/constants'
import type { ConversationListItem, Thread } from '@/lib/messaging/loaders'
import type { ReplyOptions } from '@/lib/messaging/quickReplies'
import type { InboxTab } from '@/lib/messaging/rules'

import { InboxList } from './InboxList'
import { InboxThread } from './InboxThread'
import { INBOX_PAGE } from './MessagesView'

/** Rule 25: Title Case tab names. */
export const OWNER_TAB_LABELS: Record<InboxTab, string> = {
  customers: 'Customers',
  jobs: 'Job Applicants',
  events: 'Event Guests',
  businesses: 'Businesses',
}

export const OWNER_EMPTY: Record<InboxTab, { heading: string; body: string }> = {
  customers: {
    heading: 'No Messages from Customers Yet',
    body: 'When a customer messages you from your page, the conversation shows up here.',
  },
  jobs: {
    heading: 'No Questions About Your Jobs Yet',
    body: 'When someone asks about one of your job postings, the conversation shows up here.',
  },
  events: {
    heading: 'No Questions About Your Events Yet',
    body: 'When someone asks about one of your events, the conversation shows up here.',
  },
  businesses: {
    heading: 'No Business Messages Yet',
    body: 'When you message a business from its page, or a business messages yours, the conversation shows up here.',
  },
}

export const INBOX_OFF_BODY = 'Your inbox is off. Turn it on in Inbox Settings so customers can message you.'

export function ownerInboxHref(tab: InboxTab, listing: string | null): string {
  const params = new URLSearchParams()
  if (tab !== 'customers') params.set('tab', tab)
  if (listing) params.set('listing', listing)
  const query = params.toString()
  return query ? `${OWNER_INBOX_PATH}?${query}` : OWNER_INBOX_PATH
}

/** A tab's name with its unread count as words, never a gold badge (rule 7) or brackets (rule 34). */
export function ownerTabLabel(tab: InboxTab, unread: number): string {
  const name = OWNER_TAB_LABELS[tab]
  if (unread <= 0) return name
  return `${name} · ${unread > 99 ? '99+' : unread} New`
}

export interface OwnerInbox {
  items: ConversationListItem[]
  pages: { id: string; name: string; messagingEnabled: boolean }[]
  tabs: InboxTab[]
  unread: Record<InboxTab, number>
  error?: boolean
}

/**
 * Ticket 425 (Signed-In Refresh): /dashboard/messages and one conversation, on
 * 420's Inbox template. Drawn only while FEATURE_SIGNED_IN_REFRESH is on.
 *
 * The tabs and page filter are FilterTabs chips (44px, no gold, rule 7). An
 * unread count rides in the tab's words. The list and the thread sit side by
 * side from 1024px; below it, a conversation takes the screen with "All
 * Messages" to go back, as on the member side (S17). The owner's quick and
 * saved replies come with the thread when they answer someone who wrote in.
 */
export function OwnerMessagesView({
  inbox,
  tab,
  activeFilter = null,
  postingFilter = null,
  thread = null,
  replies,
}: {
  inbox: OwnerInbox
  tab: InboxTab
  /** A page id the list is filtered to. */
  activeFilter?: string | null
  /** A posting the list is filtered to, from its page's "View Inbox". */
  postingFilter?: { id: string; name: string } | null
  thread?: Thread | null
  replies?: ReplyOptions
}) {
  const { items, pages, tabs, unread, error } = inbox
  const anyOpen = pages.some((p) => p.messagingEnabled)
  const filter = activeFilter ?? postingFilter?.id ?? null
  const empty = OWNER_EMPTY[tab]
  const inboxOff = tab === 'customers' && !anyOpen
  const settingsHref = `${OWNER_INBOX_PATH}/settings`
  // On a phone the conversation takes the screen; the controls step aside with the list.
  const phoneHide = thread ? 'hidden lg:flex' : 'flex'

  const header = (
    <PageHeader
      eyebrow="My Business"
      title="Messages"
      sub="Everything people and businesses send your pages and postings, and the businesses you write to."
      actions={
        <Link href={settingsHref as Route} className={BTN_SECONDARY}>
          <Settings className="size-4 shrink-0" aria-hidden="true" />
          Inbox Settings
        </Link>
      }
    />
  )

  return (
    <div className={INBOX_PAGE} data-testid="owner-messages-view">
      {header}

      <div className={`${phoneHide} flex-col gap-4`}>
        {pages.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-subhead text-sm text-charcoal" data-testid="inbox-accepting">
            <span className="font-semibold text-ink">Accepting New Messages</span>
            <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-2 p-0">
              {pages.map((p) => (
                <li key={p.id} className="inline-flex min-w-0 items-center gap-1.5">
                  {p.messagingEnabled ? (
                    <Check className="size-4 shrink-0 text-[#11633C]" aria-hidden="true" />
                  ) : (
                    <X className="size-4 shrink-0 text-charcoal" aria-hidden="true" />
                  )}
                  <span className="min-w-0 break-words">
                    {p.name}: {p.messagingEnabled ? 'On' : 'Off'}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <FilterTabs
          label="Inbox"
          current={ownerInboxHref(tab, filter)}
          tabs={tabs.map((t) => ({ label: ownerTabLabel(t, unread[t]), href: ownerInboxHref(t, filter) }))}
        />

        {pages.length > 1 && (
          <FilterTabs
            label="Filter by Page"
            current={ownerInboxHref(tab, activeFilter)}
            all={{ label: 'All Pages', href: ownerInboxHref(tab, null) }}
            tabs={pages.map((p) => ({ label: p.name, href: ownerInboxHref(tab, p.id) }))}
          />
        )}

        {postingFilter && (
          <p className="flex flex-wrap items-center gap-x-2 font-subhead text-base text-charcoal">
            <span>
              Showing messages about <span className="font-semibold text-ink">{postingFilter.name}</span>
            </span>
            <Link href={ownerInboxHref(tab, null) as Route} className={TEXT_LINK}>
              Show All
            </Link>
          </p>
        )}
      </div>

      {error && !thread ? (
        <Notice tone="problem" alert>
          We couldn&apos;t load your messages. Refresh to try again.
        </Notice>
      ) : !thread && items.length === 0 ? (
        <EmptyState
          title={empty.heading}
          body={inboxOff ? INBOX_OFF_BODY : empty.body}
          actions={
            inboxOff ? (
              <Link href={settingsHref as Route} className={BTN_SECONDARY}>
                Inbox Settings
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className={`grid items-start gap-6 ${items.length > 0 ? 'lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]' : ''}`}>
          {items.length > 0 && (
            <div className={`min-w-0 ${thread ? 'hidden lg:block' : ''}`}>
              <InboxList items={items} basePath={OWNER_INBOX_PATH} selectedId={thread?.id} />
            </div>
          )}
          {thread ? (
            <div className="flex min-w-0 flex-col gap-2">
              <Link href={ownerInboxHref(tab, null) as Route} className={`${TEXT_LINK} -ml-1 gap-1 self-start lg:hidden`}>
                <ChevronLeft className="size-4 shrink-0" aria-hidden="true" />
                All Messages
              </Link>
              <InboxThread thread={thread} replies={replies} />
            </div>
          ) : (
            <div
              data-testid="inbox-choose"
              className="hidden min-h-[480px] flex-col items-start justify-center gap-2 rounded-2xl border border-[#E7E6EB] bg-white px-8 py-10 lg:flex"
            >
              <h2 className="font-headline text-[20px] font-medium leading-[1.25] text-ink">Choose a Conversation</h2>
              <p className="max-w-[52ch] font-body text-base text-charcoal">Pick one from the list to read it and reply.</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
