'use client'

// The "Report a problem" button. One fixed pill in the bottom-left corner of
// every signed-in page, opening a dialog with one textarea. The row lands in
// `problem_reports` and shows up on /admin/feedback the same minute.
//
// Placement: the Tester Tour rail's collapsed pill sits at `bottom-4 right-4`
// (components/tour/TourRail.tsx). This one sits at `bottom-4 left-4` so the
// two never overlap on any viewport, and an enrolled tester sees both without
// either covering the other. On a phone-width listing page both pills lift
// above the quick-action bar while it shows (`.lift-over-quick-bar` in
// app/globals.css), so neither covers its Save button. On The Collective the
// pill rides above the phone card sheet the same way; on a computer the pill
// hides and the report sits in the Collective's More sheet instead, so nothing
// floats over the scene or the Latest feed (`.report-on-collective` and
// lib/feedback/reportBridge.ts, ticket 336). Hidden on the same routes the
// rail hides on
// (lib/tour/routes.ts): a report button floating over the admin console or the
// sign-in form is noise, not help.

import { useActionState, useEffect, useRef, useState } from 'react'
import { useFormStatus } from 'react-dom'
import { usePathname } from 'next/navigation'
import { Loader2, MessageSquareWarning } from 'lucide-react'
import { isUnder } from '@/lib/nav/rail'
import { setReportOpener } from '@/lib/feedback/reportBridge'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  submitProblemReportAction,
  type SubmitProblemReportState,
} from '@/lib/actions/feedback/submitProblemReport'
import { PROBLEM_REPORT_MAX, PROBLEM_REPORT_MIN } from '@/lib/feedback/problem-report'
import { isHiddenPath } from '@/lib/tour/routes'
import { cn } from '@/lib/utils'

function SendButton() {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex min-h-11 items-center gap-2 rounded-full bg-amber-gold px-5 py-2 font-subhead text-sm font-bold text-brand-black transition-colors hover:bg-light-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
      {pending ? 'Sending' : 'Send Report'}
    </button>
  )
}

function ReportProblemForm({ pagePath }: { pagePath: string }) {
  const [state, action] = useActionState<SubmitProblemReportState, FormData>(
    submitProblemReportAction,
    null
  )
  // CONTROLLED on purpose, same reason as TourReflectionForm: React 19 resets
  // an uncontrolled <form action> when the action resolves, which would wipe
  // the text on a validation failure.
  const [text, setText] = useState('')
  const thanksRef = useRef<HTMLParagraphElement | null>(null)

  const succeeded = state !== null && 'success' in state && state.success
  const error = state !== null && 'error' in state ? state.error : null

  useEffect(() => {
    if (succeeded) thanksRef.current?.focus({ preventScroll: true })
  }, [succeeded])

  if (succeeded) {
    return (
      <p
        ref={thanksRef}
        tabIndex={-1}
        role="status"
        className="mt-2 font-subhead text-sm text-charcoal focus:outline-none"
      >
        Thanks. We read every one of these.
      </p>
    )
  }

  const errorId = error ? 'report-problem-error' : undefined

  return (
    <form action={action} className="mt-2" noValidate>
      <input type="hidden" name="page_path" value={pagePath} />
      <label htmlFor="report-problem-body" className="font-subhead text-sm text-charcoal">
        What Went Wrong?
      </label>
      <textarea
        id="report-problem-body"
        name="body"
        rows={5}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={PROBLEM_REPORT_MAX}
        aria-invalid={!!error}
        aria-describedby={errorId}
        placeholder={`What you did, what you expected, what happened instead. At least ${PROBLEM_REPORT_MIN} characters.`}
        className="mt-1.5 w-full rounded-lg border border-charcoal/20 bg-white px-3 py-2 font-body text-sm text-charcoal placeholder:text-charcoal-faint focus:border-amber-gold focus:outline-none focus:ring-2 focus:ring-amber-gold/40"
      />
      <div className="mt-1 flex items-center justify-between">
        <span className="font-body text-xs text-charcoal-faint">
          {text.length}/{PROBLEM_REPORT_MAX}
        </span>
      </div>
      {error && (
        <p id={errorId} role="alert" className="mt-2 font-subhead text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="mt-4 flex justify-end">
        <SendButton />
      </div>
    </form>
  )
}

export function ReportProblemButton() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  // Set when another control opened the dialog (the Collective's More sheet):
  // focus goes back there on close, not to the hidden pill.
  const returnToRef = useRef<HTMLElement | null>(null)
  const hidden = isHiddenPath(pathname)

  useEffect(() => {
    if (hidden) return
    setReportOpener((returnTo) => {
      returnToRef.current = returnTo
      setOpen(true)
    })
    return () => setReportOpener(null)
  }, [hidden])

  if (hidden) return null

  return (
    <div
      className={cn(
        // report-pill: hidden on phones under the signed-in one bar, where
        // the Menu drawer offers Report a Problem instead (ticket 419).
        'report-pill lift-over-quick-bar fixed bottom-4 left-4 z-40',
        // The Collective's card sheet fills a phone's bottom edge (globals.css).
        pathname === '/flow-map' && 'lift-over-map-sheet report-on-collective',
        // The signed-in menu's black rail (w-68, lg and up) holds Sign Out in
        // this corner (ticket 252): sit just past the rail instead.
        (isUnder(pathname, '/account') || isUnder(pathname, '/dashboard')) && 'lg:left-72'
      )}
    >
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (next) returnToRef.current = null
        }}
      >
        <DialogTrigger asChild>
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-charcoal/15 bg-white px-4 py-2 font-subhead text-sm text-charcoal shadow-lg transition-colors hover:border-amber-gold/60 hover:text-brand-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-2"
          >
            <MessageSquareWarning className="size-4 text-amber" aria-hidden="true" />
            {/* Phones show just "Report" so the pill stays narrow enough to sit
                beside the tour pill down to 320px; the name still contains
                the visible text. */}
            Report<span className="max-md:sr-only"> a problem</span>
          </button>
        </DialogTrigger>
        {/* key on pathname so a report started on one page does not carry
            its text to the next; a fresh form per page. */}
        <DialogContent
          key={pathname}
          className="max-h-[90dvh] overflow-y-auto"
          onCloseAutoFocus={(e) => {
            const back = returnToRef.current
            if (!back) return
            e.preventDefault()
            returnToRef.current = null
            back.focus()
          }}
        >
          {/* p-6 matches DeleteAccountSection; pr-8 keeps the title clear of
              the absolutely-positioned close button. */}
          <div className="p-6">
            <DialogHeader className="pr-8">
              <DialogTitle>Report a Problem</DialogTitle>
              <DialogDescription>
                Something broken, confusing, or missing on this page? Tell us here. We read every
                report and reply if we need more detail.
              </DialogDescription>
            </DialogHeader>
            <ReportProblemForm pagePath={pathname} />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
