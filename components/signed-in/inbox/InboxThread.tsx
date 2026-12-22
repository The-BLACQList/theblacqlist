import { Briefcase, CalendarDays } from 'lucide-react'

import { actionName } from '@/components/account/refresh/look'
import { Notice } from '@/components/signed-in/kit/Notice'
import { Tag } from '@/components/signed-in/kit/Tag'
import { TEXT_LINK } from '@/components/signed-in/member/look'
import { MarkConversationRead } from '@/components/messaging/MarkConversationRead'
import { ReportDialog } from '@/components/messaging/ReportDialog'
import { formatMessageTime } from '@/lib/messaging/format'
import type { Thread } from '@/lib/messaging/loaders'
import type { PostingDetails } from '@/lib/messaging/postings'
import type { ReplyOptions } from '@/lib/messaging/quickReplies'

import { Composer } from './Composer'

/**
 * Ticket 420 (Signed-In Refresh): one conversation, in the Inbox template's
 * thread card. Board v3: a header with the name (h2), one meta line and
 * "View Page"; bubbles (theirs on the inset grey, mine in ink); the composer
 * in the footer. The behaviour is ThreadView's: Report the person or one
 * message, the reply notice when a reply isn't allowed, and the read mark.
 * Ticket 425: the owner inbox uses it too, with its quick and saved replies.
 */
export function InboxThread({ thread, replies }: { thread: Thread; replies?: ReplyOptions }) {
  const name = thread.counterpartName
  const viewLabel = thread.posting ? (thread.posting.kind === 'job' ? 'View Job' : 'View Event') : 'View Page'
  const meta = thread.sentAsPageName ? `You're writing as ${thread.sentAsPageName}` : thread.listingName !== name ? thread.listingName : null

  return (
    <section
      aria-labelledby="thread-title"
      data-testid="inbox-thread"
      className="flex min-h-[480px] min-w-0 flex-col overflow-hidden rounded-2xl border border-[#E7E6EB] bg-white"
    >
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[#E7E6EB] p-4 md:px-6">
        <div className="min-w-0 flex-[1_1_200px]">
          <h2 id="thread-title" className="truncate font-subhead text-base font-semibold text-ink">
            {name}
          </h2>
          {meta && <p className="truncate font-subhead text-sm text-charcoal">{meta}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {thread.listingUrl && (
            <a href={thread.listingUrl} aria-label={`${viewLabel}: ${name}`} className={TEXT_LINK}>
              {viewLabel}
            </a>
          )}
          <ReportDialog
            conversationId={thread.id}
            role={thread.role}
            counterpartName={name}
            alreadyBlocked={thread.blockedByMe}
            variant="kit"
            triggerLabel={actionName('Report', name)}
          />
        </div>
      </header>

      {thread.posting && <PostingFacts posting={thread.posting} />}

      <ol aria-label="Messages" className="m-0 flex flex-1 list-none flex-col gap-4 p-4 md:p-6">
        {thread.messages.length === 0 && (
          <li className="text-center font-subhead text-sm text-charcoal">No messages yet.</li>
        )}
        {thread.messages.map((m) => {
          const time = formatMessageTime(m.createdAt)
          return (
            <li key={m.id} className={`flex flex-col ${m.mine ? 'items-end' : 'items-start'}`}>
              <div
                className={`max-w-[min(85%,480px)] whitespace-pre-wrap break-words rounded-2xl px-4 py-3 font-body text-base sm:max-w-[min(70%,480px)] ${
                  m.mine ? 'bg-ink text-white' : 'bg-[#ECEBEF] text-ink'
                }`}
              >
                {m.body}
              </div>
              <div className="flex flex-wrap items-center gap-x-2 px-1">
                <time dateTime={m.createdAt} className="font-subhead text-[13px] text-charcoal">
                  {m.mine ? 'You · ' : ''}
                  {time}
                </time>
                {!m.mine && (
                  <ReportDialog
                    conversationId={thread.id}
                    messageId={m.id}
                    role={thread.role}
                    counterpartName={name}
                    alreadyBlocked={thread.blockedByMe}
                    variant="kit-inline"
                    triggerLabel={actionName('Report', `message from ${name}, ${time}`)}
                  />
                )}
              </div>
            </li>
          )
        })}
      </ol>

      <div className="border-t border-[#E7E6EB] p-4 md:px-6">
        {thread.canReply ? (
          <Composer conversationId={thread.id} replies={replies} />
        ) : (
          <div role="status">
            <Notice>{thread.replyNotice ?? "You can't reply to this conversation."}</Notice>
          </div>
        )}
      </div>

      {thread.unread && <MarkConversationRead conversationId={thread.id} />}
    </section>
  )
}

/** The job or event a thread is about: facts as plain text, Closed or Over as a Tag (rule 36). */
function PostingFacts({ posting }: { posting: PostingDetails }) {
  const isJob = posting.kind === 'job'
  const ended = isJob ? posting.closed : posting.over
  const Icon = isJob ? Briefcase : CalendarDays
  const facts: { label: string; value: React.ReactNode }[] = isJob
    ? [
        ...posting.facts,
        ...(posting.applyUrl
          ? [{ label: 'Apply', value: <a href={posting.applyUrl} className={TEXT_LINK}>Application Link</a> }]
          : []),
        ...(posting.applyEmail
          ? [{ label: 'Apply by Email', value: <span className="break-all">{posting.applyEmail}</span> }]
          : []),
      ]
    : [
        ...(posting.when ? [{ label: 'When', value: posting.when }] : []),
        ...(posting.where ? [{ label: 'Where', value: posting.where }] : []),
        ...(posting.priceText ? [{ label: 'Price', value: posting.priceText }] : []),
        ...(posting.ticketUrl
          ? [{ label: 'Tickets', value: <a href={posting.ticketUrl} className={TEXT_LINK}>Ticket Link</a> }]
          : []),
      ]

  return (
    <section
      aria-label={isJob ? 'About This Job' : 'About This Event'}
      className="grid gap-2 border-b border-[#E7E6EB] bg-[#F4F4F7] p-4 md:px-6"
    >
      <p className="flex flex-wrap items-center gap-2 font-subhead text-base font-semibold text-ink">
        <Icon className="size-4 shrink-0 text-charcoal" aria-hidden="true" />
        <span className="font-semibold text-charcoal">{isJob ? 'Job:' : 'Event:'}</span>
        <span className="min-w-0">{posting.title}</span>
        {ended && <Tag>{isJob ? 'Closed' : 'Over'}</Tag>}
      </p>
      {facts.length > 0 && (
        <dl className="m-0 grid gap-x-6 gap-y-1 font-subhead text-sm sm:grid-cols-2">
          {facts.map((f) => (
            <div key={f.label} className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
              <dt className="shrink-0 font-semibold text-ink">{f.label}:</dt>
              <dd className="m-0 min-w-0 text-charcoal">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}
