'use client'

import { useActionState, useId, useState } from 'react'

import { sendBusinessInviteAction } from '@/lib/actions/spend/unlistedInvite'
import type { SendBusinessInviteState } from '@/lib/actions/spend/unlistedInvite'
import {
  BUSINESS_INVITE_ADDRESS,
  BUSINESS_INVITE_STOP_LINE,
  BUSINESS_INVITE_SUBJECT,
  businessInviteBody,
  formatShortDate,
} from '@/lib/spend/unlisted'
import {
  KIT_APPROVE,
  KIT_BOX,
  KIT_ERROR,
  KIT_FIELD,
  KIT_LABEL,
  KIT_OPEN_FORM,
  KIT_SECONDARY,
  KIT_WORDS,
} from '@/components/admin/refresh/buttons'
import { KIT_HINT } from '@/components/admin/refresh/form'

interface Props {
  businessName: string
  /** The last send, or null when this business has never been emailed. */
  emailedAt: string | null
  /** The business said STOP. The button stays off for good. */
  optedOut: boolean
  siteUrl: string
}

/** A loose shape check so Preview only opens on something address-like. The server validates for real. */
const LOOKS_LIKE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const primaryBtn = `font-subhead transition-colors focus:outline-none ${KIT_APPROVE}`
const secondaryBtn = `font-subhead transition-colors focus:outline-none ${KIT_SECONDARY}`
const linkBtn = `inline-flex items-center min-h-11 font-semibold underline transition-colors min-w-11 rounded-lg font-subhead text-base text-amber underline-offset-4 hover:text-ink`

/**
 * "Email this business" (ticket 168, O2 B). The founder types the address,
 * reads the exact email, then sends it. One send per click. A business that
 * has been emailed before needs a second, explicit "Send again", checked here
 * and again on the server.
 */
export function BusinessInviteForm({ businessName, emailedAt, optedOut, siteUrl }: Props) {
  const [state, action, pending] = useActionState<SendBusinessInviteState, FormData>(
    sendBusinessInviteAction,
    null
  )
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [previewing, setPreviewing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  // A server "needs confirm" the founder already cancelled stays dismissed.
  const [dismissed, setDismissed] = useState<SendBusinessInviteState>(null)
  // The state a finished send left behind, so the panel closes once per send.
  const [handled, setHandled] = useState<SendBusinessInviteState>(null)
  const emailId = useId()

  const sent = state && 'success' in state ? state : null
  const lastEmailedAt = sent?.emailedAt ?? emailedAt
  const serverConfirm = state && 'needsConfirm' in state && state !== dismissed ? state : null
  const showConfirm = confirming || Boolean(serverConfirm)
  const confirmDate = serverConfirm?.emailedAt ?? lastEmailedAt

  // Close and reset after a successful send, during render rather than in an
  // effect (the React-recommended way to adjust state on a prop/state change).
  if (sent && handled !== state) {
    setHandled(state)
    setOpen(false)
    setPreviewing(false)
    setConfirming(false)
    setEmail('')
  }

  if (optedOut) {
    return (
      <button type="button" disabled className={secondaryBtn} aria-describedby={`${emailId}-off`}>
        Email This Business
        <span id={`${emailId}-off`} className="sr-only">
          {' '}
          Off: {businessName} said STOP.
        </span>
      </button>
    )
  }

  if (!open) {
    return (
      <div className="space-y-1">
        <button type="button" onClick={() => setOpen(true)} className={secondaryBtn}>
          Email This Business
          <span className="sr-only">: {businessName}</span>
        </button>
        {sent && (
          <p role="status" className="font-subhead text-base text-ink">
            Sent. Emailed on {formatShortDate(sent.emailedAt)}.{sent.note ? ` ${sent.note}` : ''}
          </p>
        )}
      </div>
    )
  }

  const canPreview = LOOKS_LIKE_EMAIL.test(email.trim())

  function cancel() {
    setOpen(false)
    setPreviewing(false)
    setConfirming(false)
    setDismissed(state)
  }

  return (
    <form action={action} className={`w-full border-charcoal/10 ${KIT_OPEN_FORM} space-y-4`}>
      <input type="hidden" name="business_name" value={businessName} />
      {showConfirm && <input type="hidden" name="confirm" value="yes" />}

      <div className="space-y-1">
        <label htmlFor={emailId} className={`block font-subhead ${KIT_LABEL}`}>
          Business Email
        </label>
        <p id={`${emailId}-hint`} className={`${KIT_HINT}`}>
          Used for this one email. We don&apos;t save it.
        </p>
        <input
          id={emailId}
          aria-describedby={`${emailId}-hint`}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="off"
          maxLength={254}
          required
          value={email}
          readOnly={previewing}
          onChange={(e) => setEmail(e.target.value)}
          className={`w-full border font-body focus:outline-none ${KIT_FIELD} read-only:bg-[#ECEBEF]`}
        />
      </div>

      {state && 'error' in state && state !== dismissed && (
        <p role="alert" className={`${KIT_ERROR}`}>
          {state.error}
        </p>
      )}

      {!previewing ? (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={!canPreview}
            onClick={() => setPreviewing(true)}
            className={primaryBtn}
          >
            Preview Email
          </button>
          <button type="button" onClick={cancel} className={linkBtn}>
            Cancel
          </button>
        </div>
      ) : (
        <>
          <section
            aria-label="Email preview"
            className={`space-y-2 font-body ${KIT_BOX} ${KIT_WORDS}`}
          >
            <p>
              <span className="font-semibold">To:</span> {email.trim()}
            </p>
            <p>
              <span className="font-semibold">Subject:</span> {BUSINESS_INVITE_SUBJECT}
            </p>
            <p className="break-words">{businessInviteBody(businessName, siteUrl)}</p>
            <p className="font-semibold">Button: Add your business</p>
            <hr className="border-[#E7E6EB]" />
            <p className={`${KIT_HINT}`}>{BUSINESS_INVITE_ADDRESS}</p>
            <p className={`${KIT_HINT}`}>{BUSINESS_INVITE_STOP_LINE}</p>
            <p className={`${KIT_HINT}`}>Replies go to your own email address.</p>
          </section>

          {showConfirm ? (
            <div className="space-y-2" role="group" aria-label="Send again?">
              <p className={`font-body ${KIT_WORDS}`}>
                {confirmDate
                  ? `${businessName} was already emailed on ${formatShortDate(confirmDate)}. Send again?`
                  : `${businessName} was already emailed. Send again?`}
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button type="submit" disabled={pending} className={primaryBtn}>
                  {pending ? 'Sending…' : 'Send Again'}
                </button>
                <button type="button" onClick={cancel} className={linkBtn}>
                  Don&apos;t Send
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              {lastEmailedAt ? (
                <button type="button" onClick={() => setConfirming(true)} className={primaryBtn}>
                  Send Email
                </button>
              ) : (
                <button type="submit" disabled={pending} className={primaryBtn}>
                  {pending ? 'Sending…' : 'Send Email'}
                </button>
              )}
              <button type="button" onClick={() => setPreviewing(false)} className={linkBtn}>
                Change Address
              </button>
              <button type="button" onClick={cancel} className={linkBtn}>
                Cancel
              </button>
            </div>
          )}
        </>
      )}
    </form>
  )
}
