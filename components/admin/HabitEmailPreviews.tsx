import type { ReactElement } from 'react'
import { render } from '@react-email/components'

import {
  BusinessRepliedEmail,
  NewPostEmail,
  businessRepliedSubject,
  newPostSubject,
  type HabitFooter,
} from '@/lib/email/templates/habit-alerts'
import { PREF_COPY, type NotifyPref } from '@/lib/notify/kinds'

// Tickets 365 and 378: the habit emails with sample words, for the founder's GATE-COMMS
// copy OK before FEATURE_HABITS goes on. Nothing is sent here. The footer
// links are samples; the real ones carry a signed unsubscribe link.

const SITE = 'https://theblacqlist.com'

const footer = (pref: NotifyPref): HabitFooter => ({
  switchLabel: PREF_COPY[pref].label,
  unsubscribeUrl: `${SITE}/email/unsubscribe`,
  manageUrl: `${SITE}/account/notifications`,
  postalAddress: 'The postal address from SENDER_POSTAL_ADDRESS shows here',
})

export const HABIT_PREVIEWS: { key: string; subject: string; email: ReactElement }[] = [
  {
    key: 'new-post',
    subject: newPostSubject('Sweet Auburn Bakery'),
    email: (
      <NewPostEmail
        businessName="Sweet Auburn Bakery"
        headline="Sweet Potato Pies Are Back This Weekend"
        postBody="Order by Friday noon for Saturday pickup."
        buttonUrl={`${SITE}/atlanta/business/sweet-auburn-bakery`}
        footer={footer('list_alerts')}
      />
    ),
  },
  {
    key: 'business-replied',
    subject: businessRepliedSubject('Sweet Auburn Bakery'),
    email: (
      <BusinessRepliedEmail
        businessName="Sweet Auburn Bakery"
        buttonUrl={`${SITE}/account/messages`}
        footer={footer('business_replied')}
      />
    ),
  },
]

export async function HabitEmailPreviews() {
  const rendered = await Promise.all(HABIT_PREVIEWS.map(async (p) => ({ ...p, html: await render(p.email) })))
  return (
    <section className="space-y-3" data-habit-email-previews="">
      <div>
        <h2 className="font-headline text-xl text-brand-black">Habit Emails</h2>
        <p className="font-subhead text-sm text-charcoal-soft mt-0.5">
          The emails members turn on in Notifications: a new post from a business they saved, and A Business
          Replied. Each needs your copy OK before FEATURE_HABITS goes on. Sample words, nothing is sent.
        </p>
      </div>
      {rendered.map((p) => (
        <details key={p.key} className="rounded-xl border border-charcoal/10 bg-white" data-habit-email={p.key}>
          <summary className="cursor-pointer px-4 py-3 font-subhead text-sm font-semibold text-brand-black">
            {p.subject}
          </summary>
          <iframe
            title={`${p.subject} Preview`}
            srcDoc={p.html}
            sandbox=""
            className="w-full h-[760px] border-0 bg-[#F5F5F0]"
          />
        </details>
      ))}
    </section>
  )
}
