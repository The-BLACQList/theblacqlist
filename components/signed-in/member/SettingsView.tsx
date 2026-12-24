'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import { useFormStatus } from 'react-dom'
import Link from 'next/link'
import { ChevronRight, CircleAlert, CircleCheck, Loader2 } from 'lucide-react'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { FOCUS_RING } from '@/components/account/refresh/look'
import { ErrorSummary, Field, FormSection, fieldClass } from '@/components/signed-in/kit/FormSection'
import { deleteAccountAction } from '@/lib/actions/account/deleteAccount'
import { updateProfileAction } from '@/lib/actions/account/updateProfile'
import { updateReceiptEmailsAction } from '@/lib/actions/account/updateReceiptEmails'
import { updateShowProgressAction } from '@/lib/actions/account/updateShowProgress'
import { updateNotificationPrefAction } from '@/lib/actions/account/updateNotificationPrefs'
import { PREF_COPY, type NotifyPref } from '@/lib/notify/kinds'
import { browserTimezone } from '@/app/account/notifications/NotificationSwitches'
import { BTN_PRIMARY } from './look'
import { SavingSwitch } from './SavingSwitch'

/**
 * Ticket 420 (Signed-In Refresh): Settings on the Forms template.
 *
 *   25. Hints are text under the label, never placeholders.
 *   26. Bio and Website say "Optional". Display Name does not: reviews show it.
 *   27. One error style, and on submit a summary at the top that links to each
 *       field and takes focus.
 *   28. The two email and privacy toggles are kit Switches.
 */

/** The column the settings pages sit in: one form column, narrower than a list. */
export const SETTINGS_PAGE = 'mx-auto flex max-w-[720px] flex-col gap-6'

/** N3: Danger is an outline, never a fill, and only for the destructive action. */
export const BTN_DANGER = `inline-flex min-h-11 items-center justify-center gap-2 rounded-full border-2 border-[#9E2A2A] bg-white px-5 font-subhead text-base font-semibold text-[#9E2A2A] transition-colors hover:bg-[#9E2A2A]/5 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING}`

export interface ProfileValues {
  displayName: string
  bio: string
  websiteUrl: string
}

/** The fields, in page order, so the error summary lists them top to bottom. */
const FIELDS = ['display_name', 'bio', 'website_url'] as const
type FieldName = (typeof FIELDS)[number]

function SaveButton() {
  const { pending } = useFormStatus()
  return (
    <button type="submit" disabled={pending} className={`${BTN_PRIMARY} disabled:opacity-60`}>
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
      {pending ? 'Saving…' : 'Save Changes'}
    </button>
  )
}

export function ProfileForm({ initial }: { initial: ProfileValues }) {
  const [state, action] = useActionState(updateProfileAction, null)
  const summaryRef = useRef<HTMLDivElement>(null)

  const fieldErrors = (state && 'fieldErrors' in state && state.fieldErrors) || {}
  const errorOf = (f: FieldName): string | undefined => fieldErrors[f] || undefined
  const errors = FIELDS.filter((f) => errorOf(f)).map((f) => ({ id: f, message: errorOf(f)! }))
  const isSuccess = Boolean(state && 'success' in state && state.success)
  const generalError = state && 'error' in state && errors.length === 0 ? state.error : null

  // Rule 27: after a failed submit, focus moves to the summary.
  useEffect(() => {
    if (errors.length) summaryRef.current?.querySelector<HTMLElement>('[role="alert"]')?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per submit result
  }, [state])

  return (
    <FormSection id="profile" title="Profile" sub="How you show up on reviews and on The BLACQList.">
      <div ref={summaryRef} className="empty:hidden">
        <ErrorSummary id="profile-errors" errors={errors} />
      </div>
      {isSuccess && (
        <p role="status" className="flex items-center gap-2 font-subhead text-base text-ink">
          <CircleCheck className="size-5 shrink-0 fill-ink text-white" aria-hidden="true" />
          Your profile has been updated.
        </p>
      )}
      {generalError && (
        <p role="alert" className="flex items-start gap-1.5 font-subhead text-base text-[#9E2A2A]">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {generalError}
        </p>
      )}
      <form action={action} noValidate className="grid gap-5">
        <Field
          id="display_name"
          label="Display Name"
          hint="Your reviews show your first name and last initial, like “Jasmine R.”"
          error={errorOf('display_name')}
        >
          {(p) => (
            <input
              {...p}
              name="display_name"
              type="text"
              autoComplete="name"
              maxLength={100}
              defaultValue={initial.displayName}
              className={fieldClass(Boolean(errorOf('display_name')))}
            />
          )}
        </Field>
        <Field id="bio" label="Bio" hint="Up to 500 characters." optional error={errorOf('bio')}>
          {(p) => (
            <textarea
              {...p}
              name="bio"
              rows={3}
              maxLength={500}
              defaultValue={initial.bio}
              className={`${fieldClass(Boolean(errorOf('bio')), true)} resize-y`}
            />
          )}
        </Field>
        <Field id="website_url" label="Website" hint="Starts with https://" optional error={errorOf('website_url')}>
          {(p) => (
            <input
              {...p}
              name="website_url"
              type="url"
              autoComplete="url"
              defaultValue={initial.websiteUrl}
              className={fieldClass(Boolean(errorOf('website_url')))}
            />
          )}
        </Field>
        <div className="flex justify-end">
          <SaveButton />
        </div>
      </form>
    </FormSection>
  )
}

export function ReceiptEmailsCard({ initialOn }: { initialOn: boolean }) {
  return (
    <FormSection id="receipt-emails" title="Receipt Emails">
      <SavingSwitch
        id="receipt-counted-emails"
        label="Email Me When a Receipt Is Counted"
        sub="We'll always email you if a receipt needs a fix."
        initialOn={initialOn}
        save={updateReceiptEmailsAction}
      />
    </FormSection>
  )
}

export function PrivacyCard({ initialOn }: { initialOn: boolean }) {
  return (
    <div data-testid="settings-privacy">
      <FormSection id="privacy" title="Privacy">
        <SavingSwitch
          id="progress-and-stamps"
          label="Progress and Stamps"
          sub="Your month of picks on My Account, and the Been There stamps. Only you see them."
          initialOn={initialOn}
          save={updateShowProgressAction}
          testId="progress-switch"
        />
      </FormSection>
    </div>
  )
}

function ConfirmDeleteButton({ enabled }: { enabled: boolean }) {
  const { pending } = useFormStatus()
  return (
    <button type="submit" disabled={!enabled || pending} className={BTN_DANGER}>
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
      {pending ? 'Deleting…' : 'Permanently Delete Account'}
    </button>
  )
}

/** The danger zone: the one Danger outline on the page (N3). The dialog and its rules are today's. */
export function DeleteAccountCard() {
  const [state, action] = useActionState(deleteAccountAction, null)
  const [confirmText, setConfirmText] = useState('')
  const canDelete = confirmText.trim() === 'DELETE'

  return (
    <FormSection
      id="delete-account"
      title="Delete Account"
      sub="Permanently delete your account and personal data. This cannot be undone."
    >
      <div>
        <Dialog>
          <DialogTrigger asChild>
            <button type="button" className={BTN_DANGER}>
              Delete My Account…
            </button>
          </DialogTrigger>
          <DialogContent>
            <div className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-6">
              <DialogHeader>
                <DialogTitle>Delete Your Account?</DialogTitle>
                <DialogDescription>This is permanent and cannot be undone.</DialogDescription>
              </DialogHeader>
              <div className="mt-4 grid gap-4 font-body text-base text-ink">
                <div>
                  <p className="mb-1 font-subhead font-semibold">What We Delete</p>
                  <ul className="list-inside list-disc space-y-0.5 text-charcoal">
                    <li>Your account and sign-in</li>
                    <li>Your saved businesses and reviews</li>
                    <li>Your receipts and personal spend records</li>
                    <li>Documents you sent to claim or verify a business</li>
                    <li>Your name and contact details on claims and booking requests</li>
                    <li>Your paid plan, if you have one: cancelled right away, with no further charges</li>
                  </ul>
                </div>
                <div>
                  <p className="mb-1 font-subhead font-semibold">What Stays</p>
                  <ul className="list-inside list-disc space-y-0.5 text-charcoal">
                    <li>Businesses you listed remain in the directory as unclaimed</li>
                    <li>Community spend totals already counted</li>
                  </ul>
                </div>
                <div>
                  <p className="mb-1 font-subhead font-semibold">
                    Want to Remove Your Community Spending Contributions?
                  </p>
                  <p className="text-charcoal">
                    Once your account is deleted, we may no longer be able to identify and remove your
                    individual contributions from The Collective. Request removal before continuing if
                    you want your eligible spending taken out. Email{' '}
                    <a
                      href="mailto:privacy@theblacqlist.com"
                      className={`text-ink underline underline-offset-2 ${FOCUS_RING}`}
                    >
                      privacy@theblacqlist.com
                    </a>
                    .
                  </p>
                </div>
              </div>
              <form action={action} className="mt-5 grid gap-4">
                <Field id="confirm-delete" label="Type DELETE to Confirm" error={state?.error ?? undefined}>
                  {(p) => (
                    <input
                      {...p}
                      name="confirm"
                      type="text"
                      autoComplete="off"
                      value={confirmText}
                      onChange={(e) => setConfirmText(e.target.value)}
                      className={fieldClass(Boolean(state?.error))}
                    />
                  )}
                </Field>
                <div className="flex justify-end">
                  <ConfirmDeleteButton enabled={canDelete} />
                </div>
              </form>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </FormSection>
  )
}

/** Settings → Notifications: one row link, the 44px target is the whole card. */
export function NotificationsLinkCard() {
  return (
    <Link
      href="/account/notifications"
      className={`flex min-h-11 items-center justify-between gap-4 rounded-2xl border border-[#E7E6EB] bg-white p-5 hover:border-[#85838A] md:p-6 ${FOCUS_RING}`}
    >
      <span className="min-w-0">
        <span className="block font-headline text-[20px] font-medium leading-[1.25] text-ink">Notifications</span>
        <span className="mt-1 block font-body text-base text-charcoal">
          Pick the emails you want, like the Weekly Edit.
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-charcoal" aria-hidden="true" />
    </Link>
  )
}

/** Notifications: the habit emails as kit Switches, saved with the browser's time zone (ticket 361). */
export function NotificationsCard({ prefs, initial }: { prefs: NotifyPref[]; initial: Record<NotifyPref, boolean> }) {
  return (
    <FormSection
      id="habit-emails"
      title="Emails You Choose"
      sub="Each one is off until you turn it on. Alerts are capped at 2 a week, and every email has a one-click unsubscribe link."
    >
      <div className="grid gap-1">
        {prefs.map((pref) => (
          <SavingSwitch
            key={pref}
            id={`notify-${pref}`}
            label={PREF_COPY[pref].label}
            sub={PREF_COPY[pref].hint}
            initialOn={initial[pref]}
            save={(next) => updateNotificationPrefAction(pref, next, browserTimezone())}
          />
        ))}
      </div>
    </FormSection>
  )
}
