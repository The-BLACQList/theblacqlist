'use client'

import { useState, useTransition } from 'react'
import { CircleAlert, Loader2, Trash2 } from 'lucide-react'

import { FOCUS_RING, TARGET, actionName } from '@/components/account/refresh/look'
import { DEFAULT_HINT } from '@/components/dashboard/InboxSwitch'
import { BlockButton } from '@/components/messaging/BlockButton'
import { Field, FormSection, fieldClass } from '@/components/signed-in/kit/FormSection'
import { Notice } from '@/components/signed-in/kit/Notice'
import { Tag } from '@/components/signed-in/kit/Tag'
import { SavingSwitch } from '@/components/signed-in/member/SavingSwitch'
import { BTN_PRIMARY } from '@/components/signed-in/member/look'
import { setInboxOpenAction } from '@/lib/actions/messaging/setInboxOpen'
import { createSavedReplyAction, deleteSavedReplyAction, type SavedReply } from '@/lib/actions/messaging/savedReplies'
import {
  MESSAGE_MAX_LENGTH,
  SAVED_REPLY_KINDS,
  SAVED_REPLY_LIMIT,
  SAVED_REPLY_TITLE_MAX,
  type SavedReplyKind,
} from '@/lib/messaging/constants'
import type { OwnedPosting, OwnerListingOption } from '@/lib/messaging/loaders'

/**
 * Ticket 420 (Signed-In Refresh): Messages → Inbox Settings on the Forms
 * template. Drawn only while FEATURE_SIGNED_IN_REFRESH is on. The same four
 * sections and the same saves as today; the switches are kit Switches (rule
 * 28), the saved-reply form uses Field (rules 25 to 27), and every repeated
 * action says which item it is for (rule 19).
 */

/** Title Case for the new look (SAVED_REPLY_KIND_LABELS stays as today's). */
const KIND_LABEL: Record<SavedReplyKind, string> = {
  any: 'Any Conversation',
  customer: 'Customers',
  job: 'Job Applicants',
  event: 'Event Guests',
}

const inboxSaved = (on: boolean) => (on ? 'Inbox open.' : 'Inbox closed.')

export function InboxSettingsView({
  pages,
  postings,
  failed,
  blocked,
  saved,
}: {
  pages: OwnerListingOption[]
  postings: OwnedPosting[]
  /** The pages could not be read. */
  failed: boolean
  blocked: { userId: string; displayName: string }[]
  saved: SavedReply[]
}) {
  return (
    <>
      <FormSection id="inbox-pages" title="Your Pages">
        {failed ? (
          <Notice tone="problem">We couldn&apos;t load your pages. Refresh to try again.</Notice>
        ) : (
          <ul className="m-0 grid list-none gap-4 p-0">
            {pages.map((p) => (
              <li key={p.id} className="grid gap-1 border-t border-[#E7E6EB] pt-4 first:border-t-0 first:pt-0">
                <p className="flex flex-wrap items-center gap-2 font-subhead text-base font-semibold text-ink">
                  {p.name}
                  {!p.published && <Tag>Not Live Yet</Tag>}
                </p>
                {!p.published && (
                  <p className="font-subhead text-sm text-charcoal">Takes messages once it is published.</p>
                )}
                <SavingSwitch
                  id={`inbox-open-${p.id}`}
                  label={`Let Customers Message ${p.name}`}
                  sub={DEFAULT_HINT}
                  initialOn={p.messagingEnabled}
                  save={(next) => setInboxOpenAction(p.id, next)}
                  savedText={inboxSaved}
                />
              </li>
            ))}
          </ul>
        )}
      </FormSection>

      {postings.length > 0 && (
        <FormSection
          id="inbox-postings"
          title="Job and Event Postings"
          sub="A posting linked to one of your pages takes messages when that page does. Jobs stop taking new messages once they close, and events once they're over."
        >
          <ul className="m-0 grid list-none gap-4 p-0">
            {postings.map((p) => {
              const linkedOpen = pages.find((pg) => pg.id === p.linkedPageId)?.messagingEnabled
              return (
                <li key={p.id} className="grid gap-1 border-t border-[#E7E6EB] pt-4 first:border-t-0 first:pt-0">
                  <p className="flex flex-wrap items-center gap-2 font-subhead text-base font-semibold text-ink">
                    <span className="font-normal text-charcoal">{p.kind === 'job' ? 'Job ·' : 'Event ·'}</span>
                    {p.name}
                    {!p.published && <Tag>Not Live</Tag>}
                  </p>
                  {p.linkedPageId ? (
                    <p className="font-body text-base text-charcoal">
                      Follows {p.linkedPageName ?? 'your page'}&apos;s inbox. {linkedOpen ? 'Open' : 'Closed'} right
                      now.
                    </p>
                  ) : (
                    <SavingSwitch
                      id={`inbox-open-${p.id}`}
                      label={`Let People Message About ${p.name}`}
                      sub={
                        p.kind === 'job'
                          ? 'When on, job seekers can ask about this role from the posting. Turning it off stops new conversations; you can still reply to existing ones.'
                          : 'When on, people can ask about this event from the posting. Turning it off stops new conversations; you can still reply to existing ones.'
                      }
                      initialOn={p.messagingEnabled}
                      save={(next) => setInboxOpenAction(p.id, next)}
                      savedText={inboxSaved}
                    />
                  )}
                </li>
              )
            })}
          </ul>
        </FormSection>
      )}

      <FormSection
        id="saved-replies"
        title="Saved Replies"
        sub="Offered as quick replies when you answer a message. Picking one fills the reply box for you to edit; it never sends by itself."
      >
        <SavedReplies initial={saved} />
      </FormSection>

      <FormSection
        id="blocked"
        title="Blocked"
        sub="People you block can't message any of your pages, as themselves or as a business. They aren't told."
      >
        {blocked.length === 0 ? (
          <p className="font-body text-base text-charcoal">You haven&apos;t blocked anyone.</p>
        ) : (
          <ul aria-label="Blocked People" className="m-0 grid list-none p-0">
            {blocked.map((b) => (
              <li
                key={b.userId}
                className="flex flex-wrap items-center justify-between gap-x-3 border-t border-[#E7E6EB] py-1 first:border-t-0"
              >
                <span className="min-w-0 truncate font-subhead text-base text-ink">{b.displayName}</span>
                <BlockButton customerUserId={b.userId} blocked variant="kit-link" name={b.displayName} />
              </li>
            ))}
          </ul>
        )}
      </FormSection>
    </>
  )
}

/** SavedRepliesManager's behaviour, on the kit's form parts. Nothing here sends a message. */
function SavedReplies({ initial }: { initial: SavedReply[] }) {
  const [replies, setReplies] = useState(initial)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [kind, setKind] = useState<SavedReplyKind>('any')
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const full = replies.length >= SAVED_REPLY_LIMIT

  function add(e: React.FormEvent) {
    e.preventDefault()
    setMessage(null)
    startTransition(async () => {
      const result = await createSavedReplyAction({ title, body, kind })
      if ('error' in result) {
        setMessage({ ok: false, text: result.error })
        return
      }
      setReplies((rs) => [...rs, result.reply])
      setTitle('')
      setBody('')
      setMessage({ ok: true, text: `Saved "${result.reply.title}".` })
    })
  }

  function remove(id: string) {
    setMessage(null)
    setDeletingId(id)
    startTransition(async () => {
      const result = await deleteSavedReplyAction(id)
      setDeletingId(null)
      if ('error' in result) {
        setMessage({ ok: false, text: result.error })
        return
      }
      setReplies((rs) => rs.filter((r) => r.id !== id))
    })
  }

  return (
    <div className="grid gap-5" data-testid="saved-replies">
      {replies.length === 0 ? (
        <p className="font-body text-base text-charcoal">
          No saved replies yet. Add one below, or use Save as Reply under any reply you write.
        </p>
      ) : (
        <ul aria-label="Saved Replies" className="m-0 grid list-none rounded-xl border border-[#E7E6EB] p-0">
          {replies.map((r) => (
            <li key={r.id} className="flex items-start gap-3 border-t border-[#E7E6EB] px-4 py-3 first:border-t-0">
              <div className="grid min-w-0 flex-1 gap-1">
                <p className="flex flex-wrap items-center gap-2 font-subhead text-base font-semibold text-ink">
                  <span className="min-w-0 break-words">{r.title}</span>
                  <Tag>{KIND_LABEL[r.kind]}</Tag>
                </p>
                <p className="line-clamp-2 whitespace-pre-wrap break-words font-subhead text-sm text-charcoal">
                  {r.body}
                </p>
              </div>
              <button
                type="button"
                onClick={() => remove(r.id)}
                disabled={isPending}
                aria-label={actionName('Delete', r.title)}
                className={`${TARGET} shrink-0 justify-center rounded-full text-charcoal hover:bg-[#ECEBEF] hover:text-[#9E2A2A] disabled:opacity-60 ${FOCUS_RING}`}
              >
                {deletingId === r.id ? (
                  <Loader2 className="size-5 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="size-5" aria-hidden="true" />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="font-subhead text-sm text-charcoal">
        {replies.length} of {SAVED_REPLY_LIMIT} saved
      </p>

      {full ? (
        <Notice>You&apos;ve saved {SAVED_REPLY_LIMIT} replies. Delete one to add another.</Notice>
      ) : (
        <form
          onSubmit={add}
          aria-labelledby="add-reply-title"
          className="grid gap-4 rounded-xl border border-[#E7E6EB] bg-[#F4F4F7] p-4 md:p-5"
        >
          <h3 id="add-reply-title" className="font-subhead text-base font-semibold text-ink">
            Add a Reply
          </h3>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,220px)]">
            <Field id="new-reply-title" label="Name" hint="The words on the quick-reply chip.">
              {(p) => (
                <input
                  {...p}
                  type="text"
                  value={title}
                  maxLength={SAVED_REPLY_TITLE_MAX}
                  onChange={(e) => setTitle(e.target.value)}
                  className={fieldClass(false)}
                />
              )}
            </Field>
            <Field id="new-reply-kind" label="Offer It On" hint="Which threads show it.">
              {(p) => (
                <select
                  {...p}
                  value={kind}
                  onChange={(e) => setKind(e.target.value as SavedReplyKind)}
                  className={fieldClass(false)}
                >
                  {SAVED_REPLY_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {KIND_LABEL[k]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>
          <Field id="new-reply-body" label="Reply">
            {(p) => (
              <textarea
                {...p}
                rows={3}
                value={body}
                maxLength={MESSAGE_MAX_LENGTH}
                onChange={(e) => setBody(e.target.value)}
                className={`${fieldClass(false, true)} resize-y`}
              />
            )}
          </Field>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isPending || !title.trim() || !body.trim()}
              className={`${BTN_PRIMARY} disabled:cursor-not-allowed disabled:opacity-60`}
            >
              {isPending && deletingId === null && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              Save Reply
            </button>
          </div>
        </form>
      )}

      <div aria-live="polite">
        {message &&
          (message.ok ? (
            <p role="status" className="font-subhead text-base text-ink">
              {message.text}
            </p>
          ) : (
            <p role="alert" className="flex items-start gap-1.5 font-subhead text-base text-[#9E2A2A]">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {message.text}
            </p>
          ))}
      </div>
    </div>
  )
}
