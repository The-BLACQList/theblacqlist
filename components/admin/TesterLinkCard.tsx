'use client'

import { useActionState, useState } from 'react'
import {
  mintTesterLinkAction,
  revokeTesterLinkAction,
} from '@/lib/actions/admin/testerLinks'
import { TESTER_CAP } from '@/lib/tester/cap'
import { KIT_APPROVE, KIT_BOX, KIT_DANGER, KIT_ERROR, KIT_FIELD, KIT_LABEL, KIT_SECONDARY, KIT_WORDS } from '@/components/admin/refresh/buttons'
import { KIT_HINT, KIT_NO_EXAMPLE, KIT_TICK, OptionalMark } from '@/components/admin/refresh/form'

const LABEL_CLASS = `block font-subhead ${KIT_LABEL}`
const HINT_CLASS = `mt-0.5 ${KIT_HINT}`
const INPUT_CLASS = `mt-1.5 w-full max-w-md border font-body focus:outline-none focus:ring-2 focus:ring-amber-gold/40 ${KIT_FIELD} ${KIT_NO_EXAMPLE}`
const COPY_CLASS = `font-subhead transition-colors ${KIT_SECONDARY}`
const BUTTON_CLASS = `font-subhead transition-colors ${KIT_APPROVE}`

/**
 * Mint a one-tap link. The link comes back once, in this component's state,
 * and is gone on reload: the database only has its hash. Copy it straight
 * into the text to the tester.
 */
export function MintTesterLinkForm() {
  const [state, dispatch, pending] = useActionState(mintTesterLinkAction, null)
  const [kind, setKind] = useState<'supporter' | 'owner' | 'shared'>('supporter')
  const [copied, setCopied] = useState(false)

  const error = state !== null && 'error' in state ? state.error : null
  const minted = state !== null && 'success' in state ? state : null

  async function copyLink(link: string) {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="space-y-4">
      <form
        action={(formData) => {
          setCopied(false)
          dispatch(formData)
        }}
        className="space-y-3"
      >
        <fieldset>
          <legend className={LABEL_CLASS}>Who Is It For</legend>
          <div className="mt-1.5 flex flex-wrap gap-4">
            {(['supporter', 'owner', 'shared'] as const).map((value) => (
              <label
                key={value}
                className="inline-flex items-center gap-2 font-body min-h-11 text-base text-ink"
              >
                <input
                  type="radio"
                  name="kind"
                  value={value}
                  checked={kind === value}
                  onChange={() => setKind(value)}
                  className={`${KIT_TICK}`}
                />
                {value === 'supporter' ? (
                  'Supporter'
                ) : value === 'owner' ? (
                  'Listing Owner'
                ) : (
                  <>
                    Shared · Up to {TESTER_CAP} People
                  </>
                )}
              </label>
            ))}
          </div>
          {kind === 'shared' && (
            <p className={HINT_CLASS}>
              One link you can post or forward. Each person picks business owner or supporter and
              gets their own account. It stops letting people in once {TESTER_CAP} testers are on
              the tour, counting everyone from every link.
            </p>
          )}
        </fieldset>

        <div>
          <label htmlFor="link-label" className={LABEL_CLASS}>
            Label
          </label>
          <p className={HINT_CLASS}>A tag like T-07 so you can tell links apart. Not a name.</p>
          <input
            id="link-label"
            name="label"
            type="text"
            required
            maxLength={40}
            placeholder="T-07"
            className={INPUT_CLASS}
          />
        </div>

        {kind === 'owner' && (
          <div>
            <label htmlFor="link-listing" className={LABEL_CLASS}>
              Listing ID or Slug
              <OptionalMark />
            </label>
            <p className={HINT_CLASS}>
              Leave blank if they don&rsquo;t have a page yet. With a listing, the link signs in as
              its owner. Without one, they start on the choices to claim or create their page, and
              their free month goes on it once it&rsquo;s live.
                {' '}
                Example: harlem-coffee-co, or the listing ID.
            </p>
            <input
              id="link-listing"
              name="listing"
              type="text"
              placeholder="e.g. harlem-coffee-co or a UUID"
              className={INPUT_CLASS}
            />
          </div>
        )}

        {kind !== 'shared' && (
          <div>
            <label htmlFor="link-email" className={LABEL_CLASS}>
              {kind === 'supporter' ? 'Supporter Email' : 'Owner Email'}
              <OptionalMark />
            </label>
            <p className={HINT_CLASS}>
              {kind === 'owner' ? 'Only for an owner with no page yet. ' : ''}
              Leave it blank and the tester types their own email when they tap Start. If you fill
              it in, the link signs in to that account and makes it if it does not exist yet.
            </p>
            <input
              id="link-email"
              name="email"
              type="email"
              autoComplete="off"
              placeholder="name@example.com"
              className={INPUT_CLASS}
            />
          </div>
        )}

        {error && (
          <p role="alert" className={`${KIT_ERROR}`}>
            {error}
          </p>
        )}

        <button type="submit" disabled={pending} className={BUTTON_CLASS}>
          {pending ? 'Making link…' : 'Make Link'}
        </button>
      </form>

      {minted && (
        <div
          role="status"
          className={`space-y-2 ${KIT_BOX}`}
        >
          <p className={`font-subhead font-semibold ${KIT_WORDS}`}>
            Link for {minted.label}. It shows once, so copy it now.
          </p>
          {minted.existingAccount && (
            <p className={`font-body ${KIT_WORDS}`}>
              This email already has an account. The link signs in to it. Revoke it below if
              that&rsquo;s not who you meant.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <input
              readOnly
              value={minted.link}
              aria-label="One-tap link"
              onFocus={(e) => e.currentTarget.select()}
              className={`w-full max-w-md border font-mono ${KIT_FIELD}`}
            />
            <button type="button" onClick={() => copyLink(minted.link)} className={COPY_CLASS}>
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <p className="font-body text-base text-charcoal">
            {minted.shared
              ? `Works for fourteen days, for up to ${TESTER_CAP} new people, and stops when the test is full. Each person gets their own account, so it is safe to share.`
              : 'Works five times for fourteen days. Anyone holding it signs in as this tester, so send it only to them.'}
          </p>
        </div>
      )}
    </div>
  )
}

export function RevokeLinkButton({ inviteId, label }: { inviteId: string; label: string }) {
  const [state, dispatch, pending] = useActionState(revokeTesterLinkAction, null)

  const error = state !== null && 'error' in state ? state.error : null

  return (
    <div className="flex items-center justify-end gap-2">
      {error && (
        <p className={`max-w-[160px] text-right ${KIT_ERROR}`}>
          {error}
        </p>
      )}
      <form action={dispatch}>
        <input type="hidden" name="invite_id" value={inviteId} />
        <button
          type="submit"
          disabled={pending}
          className={`font-subhead ${KIT_DANGER} md:text-sm`}
        >
          {pending ? 'Revoking…' : 'Revoke'}
          <span className="sr-only inline"> {label}</span>
        </button>
      </form>
    </div>
  )
}
