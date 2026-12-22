'use client'

import { useActionState, useRef, useState, useTransition } from 'react'
import { BookmarkPlus, CircleAlert, Loader2 } from 'lucide-react'

import { FOCUS_RING } from '@/components/account/refresh/look'
import { fieldClass } from '@/components/signed-in/kit/FormSection'
import { BTN_PRIMARY, BTN_SECONDARY } from '@/components/signed-in/member/look'
import { createSavedReplyAction } from '@/lib/actions/messaging/savedReplies'
import { sendMessageAction, type SendMessageState } from '@/lib/actions/messaging/sendMessage'
import { MESSAGE_MAX_LENGTH, SAVED_REPLY_TITLE_MAX } from '@/lib/messaging/constants'
import { insertReply, type ReplyOptions } from '@/lib/messaging/quickReplies'

/**
 * Ticket 420 (Signed-In Refresh): the thread's reply box. Rule 31: the field
 * is named "Message" (a real label, visually hidden); the placeholder is only
 * an example, never the name. Send is the area's one Primary (rule 11), not
 * gold (rule 7). Same behaviour as ReplyBox: Ctrl or ⌘ + Enter sends, the box
 * clears on success, and the count shows when fewer than 200 characters are
 * left. A failed send uses the one error style (rule 27).
 *
 * Ticket 425: on the owner side it also carries ReplyBox's quick and saved
 * replies. A chip fills the box and never sends; each chip is a 44px target
 * (rule 29). Save as Reply keeps what is in the box for threads of the same
 * kind, and sits outside the send form so it can never submit it.
 */
export function Composer({ conversationId, replies }: { conversationId: string; replies?: ReplyOptions }) {
  const [body, setBody] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [state, formAction, isPending] = useActionState(async (prev: SendMessageState, formData: FormData) => {
    const result = await sendMessageAction(prev, formData)
    if (result && 'success' in result) {
      setBody('')
      textareaRef.current?.focus()
    }
    return result
  }, null)

  const remaining = MESSAGE_MAX_LENGTH - body.length
  const error = state && 'error' in state ? state.error : null

  function pickReply(text: string) {
    const next = insertReply(body, text)
    setBody(next)
    // Cursor at the end so the owner can edit before sending.
    requestAnimationFrame(() => {
      const el = textareaRef.current
      if (!el) return
      el.focus()
      el.setSelectionRange(next.length, next.length)
    })
  }

  const chips = replies
    ? [
        ...replies.quick.map((q) => ({ key: `q-${q.id}`, label: q.label, text: q.text })),
        ...replies.saved.map((r) => ({ key: `s-${r.id}`, label: r.title, text: r.body })),
      ]
    : []

  return (
    <div className="grid gap-3">
      {chips.length > 0 && (
        <div data-testid="quick-replies">
          <p id="quick-replies-label" className="font-subhead text-sm font-semibold text-ink">
            Quick Replies
          </p>
          <p id="quick-replies-hint" className="font-subhead text-sm text-charcoal">
            A reply fills the box for you to edit. It never sends by itself.
          </p>
          <ul aria-labelledby="quick-replies-label" aria-describedby="quick-replies-hint" className="mt-2 flex flex-wrap gap-2">
            {chips.map((c) => (
              <li key={c.key} className="min-w-0 max-w-full">
                <button
                  type="button"
                  onClick={() => pickReply(c.text)}
                  title={c.text}
                  className={`inline-flex min-h-11 max-w-[16rem] items-center truncate rounded-full border border-[#85838A] bg-white px-4 font-subhead text-sm font-semibold text-ink hover:border-ink ${FOCUS_RING}`}
                >
                  <span className="truncate">{c.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <form action={formAction} className="grid gap-2" data-testid="composer">
        <input type="hidden" name="conversation_id" value={conversationId} />
        <label htmlFor="message-body" className="sr-only">
          Message
        </label>
        <div className="flex flex-wrap items-end gap-3">
          <textarea
            ref={textareaRef}
            id="message-body"
            name="body"
            rows={2}
            required
            maxLength={MESSAGE_MAX_LENGTH}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              // Cmd/Ctrl+Enter sends; plain Enter keeps its newline.
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && body.trim()) {
                e.preventDefault()
                e.currentTarget.form?.requestSubmit()
              }
            }}
            placeholder="Write a Message"
            aria-describedby={error ? 'message-error' : 'message-help'}
            aria-invalid={error ? true : undefined}
            className={`${fieldClass(Boolean(error))} min-h-12 flex-[1_1_220px] resize-y py-3 placeholder:text-charcoal`}
          />
          <button
            type="submit"
            disabled={isPending || body.trim().length === 0}
            className={`${BTN_PRIMARY} disabled:cursor-not-allowed disabled:opacity-60`}
          >
            {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            Send
          </button>
        </div>
        <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 font-subhead text-sm text-charcoal">
          {error ? (
            <p id="message-error" role="alert" className="flex items-start gap-1.5 text-[#9E2A2A]">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {error}
            </p>
          ) : (
            <p id="message-help" className="hidden lg:block">
              Ctrl or ⌘ + Enter to send.
            </p>
          )}
          {remaining < 200 && <p aria-live="polite">{remaining} characters left</p>}
        </div>
      </form>
      {replies && <SaveAsReply body={body} kind={replies.kind} />}
    </div>
  )
}

/** Ticket 425: ReplyBox's Save as Reply in the new look. */
function SaveAsReply({ body, kind }: { body: string; kind: ReplyOptions['kind'] }) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [isPending, startTransition] = useTransition()
  const hasBody = body.trim().length > 0

  function save() {
    startTransition(async () => {
      const result = await createSavedReplyAction({ title, body, kind })
      if ('error' in result) {
        setMessage({ ok: false, text: result.error })
        return
      }
      setMessage({ ok: true, text: `Saved "${result.reply.title}". It's now in your Quick Replies.` })
      setTitle('')
      setOpen(false)
    })
  }

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-subhead text-sm">
        <button
          type="button"
          disabled={!hasBody}
          onClick={() => {
            setMessage(null)
            setOpen(true)
          }}
          className={`inline-flex min-h-11 items-center gap-1.5 font-semibold text-ink underline underline-offset-4 disabled:cursor-not-allowed disabled:text-charcoal disabled:no-underline ${FOCUS_RING}`}
        >
          <BookmarkPlus className="size-4" aria-hidden="true" />
          Save as Reply
        </button>
        {message && (
          <p role={message.ok ? 'status' : 'alert'} className={message.ok ? 'text-charcoal' : 'text-[#9E2A2A]'}>
            {message.text}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-end gap-2 rounded-xl border border-[#E7E6EB] bg-[#F4F4F7] p-3">
      <div className="min-w-0 flex-[1_1_12rem]">
        <label htmlFor="saved-reply-title" className="block font-subhead text-sm font-semibold text-ink">
          Name This Reply
        </label>
        <p id="saved-reply-hint" className="font-subhead text-sm text-charcoal">
          A short name, like Interview Times.
        </p>
        <input
          id="saved-reply-title"
          type="text"
          value={title}
          maxLength={SAVED_REPLY_TITLE_MAX}
          autoFocus
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              if (title.trim() && !isPending) save()
            }
            if (e.key === 'Escape') setOpen(false)
          }}
          aria-describedby="saved-reply-hint"
          className={`${fieldClass(Boolean(message && !message.ok))} mt-1`}
        />
      </div>
      <button
        type="button"
        onClick={save}
        disabled={isPending || !title.trim() || !hasBody}
        className={`${BTN_PRIMARY} disabled:cursor-not-allowed disabled:opacity-60`}
      >
        {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
        Save
      </button>
      <button type="button" onClick={() => setOpen(false)} className={BTN_SECONDARY}>
        Cancel
      </button>
      {message && !message.ok && (
        <p role="alert" className="flex w-full items-start gap-1.5 font-subhead text-sm text-[#9E2A2A]">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {message.text}
        </p>
      )}
    </div>
  )
}
