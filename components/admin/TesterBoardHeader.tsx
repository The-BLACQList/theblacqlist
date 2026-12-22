'use client'

import { useState } from 'react'

import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { InviteTesterForm } from '@/components/admin/TesterTourActions'
import { MintTesterLinkForm } from '@/components/admin/TesterLinkCard'
import { FOCUS_RING } from '@/components/account/refresh/look'
import { PANEL } from '@/components/admin/adminClasses'

type Open = 'invite' | 'link' | null

const OUTLINE =
  'min-h-11 rounded-lg border border-charcoal/25 bg-white px-4 font-subhead text-sm font-semibold text-ink hover:border-charcoal/50 look-new:rounded-full look-new:border-[#85838A] look-new:px-5 look-new:text-base'
const SOLID =
  'min-h-11 rounded-lg bg-ink px-4 font-subhead text-sm font-semibold text-white hover:bg-charcoal look-new:rounded-full look-new:px-5 look-new:text-base'

/**
 * The two ways to add a tester, tucked behind buttons so the spots come first
 * (ticket 137). The forms are unchanged. A made link lives in the form's own
 * state, so closing the panel drops it, as reloading always has.
 */
export function TesterBoardHeader({ taken, cap }: { taken: number; cap: number }) {
  const [open, setOpen] = useState<Open>(null)

  const toggle = (which: Exclude<Open, null>) => setOpen((o) => (o === which ? null : which))

  return (
    <div className="space-y-4">
      <PageHeader
        title="Testers"
        sub={
          <>
            <strong>
              {taken} of {cap} spots taken.
            </strong>{' '}
            <span className="text-[#55545a]">
              {taken >= cap
                ? 'The test is full. New people see a waitlist message until you end someone.'
                : 'Tap a spot to see that tester.'}
            </span>
          </>
        }
        plain={{
          wrap: 'flex flex-wrap items-end justify-between gap-4',
          title: 'font-headline text-2xl text-ink',
          sub: 'mt-0.5 font-body text-sm text-ink',
        }}
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              aria-expanded={open === 'invite'}
              aria-controls="tester-add-panel"
              onClick={() => toggle('invite')}
              className={OUTLINE}
            >
              Invite by Listing
            </button>
            <button
              type="button"
              aria-expanded={open === 'link'}
              aria-controls="tester-add-panel"
              onClick={() => toggle('link')}
              className={SOLID}
            >
              Make a Link
            </button>
          </div>
        }
      />

      {open && (
        <section
          id="tester-add-panel"
          aria-labelledby="tester-add-heading"
          className={`${PANEL} p-5`}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2
                id="tester-add-heading"
                className="font-subhead text-sm font-bold uppercase tracking-wide text-ink look-new:font-headline look-new:text-[20px] look-new:font-medium look-new:normal-case look-new:leading-[1.25] look-new:tracking-normal"
              >
                {open === 'invite' ? 'Invite by Listing' : 'Make a One-Tap Link'}
              </h2>
              {open === 'link' && (
                <p className="mt-1 font-body text-xs text-[#55545a] look-new:text-base">
                  One tap signs the tester in, enrolls them and opens the tour. No sign-up form.
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setOpen(null)}
              className={`min-h-11 rounded-lg px-3 font-subhead text-sm font-semibold text-[#55545a] hover:text-ink look-new:text-base look-new:text-ink look-new:underline-offset-4 look-new:hover:underline ${FOCUS_RING}`}
            >
              Close
            </button>
          </div>
          <div className="mt-3">
            {open === 'invite' ? <InviteTesterForm /> : <MintTesterLinkForm />}
          </div>
        </section>
      )}
    </div>
  )
}
