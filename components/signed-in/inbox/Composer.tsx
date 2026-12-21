'use client'

import { useActionState, useRef, useState } from 'react'
import { CircleAlert, Loader2 } from 'lucide-react'

import { fieldClass } from '@/components/signed-in/kit/FormSection'
import { BTN_PRIMARY } from '@/components/signed-in/member/look'
import { sendMessageAction, type SendMessageState } from '@/lib/actions/messaging/sendMessage'
import { MESSAGE_MAX_LENGTH } from '@/lib/messaging/constants'

/**
 * Ticket 420 (Signed-In Refresh): the thread's reply box. Rule 31: the field
 * is named "Message" (a real label, visually hidden); the placeholder is only
 * an example, never the name. Send is the area's one Primary (rule 11), not
 * gold (rule 7). Same behaviour as ReplyBox: Ctrl or ⌘ + Enter sends, the box
 * clears on success, and the count shows when fewer than 200 characters are
 * left. A failed send uses the one error style (rule 27).
 */
export function Composer({ conversationId }: { conversationId: string }) {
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

  return (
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
  )
}
