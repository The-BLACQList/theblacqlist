import Link from 'next/link'
import type { Metadata } from 'next'

import { isNotifyPref, PREF_NOUN } from '@/lib/notify/kinds'
import { unsubscribeTokenValid } from '@/lib/notify/token'

// Ticket 361: where a habit email's Unsubscribe link lands. Opening it changes
// nothing (mail scanners open links); the button posts to
// /api/email/unsubscribe, which sends the member back here with ?status=.

export const metadata: Metadata = {
  title: 'Unsubscribe',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

export const dynamic = 'force-dynamic'

function one(value: string | string[] | undefined): string | null {
  return typeof value === 'string' ? value : null
}

function Frame({ heading, children }: { heading: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <div className="rounded-2xl border border-charcoal/10 bg-white p-8">
        <h1 className="font-headline text-2xl text-brand-black">{heading}</h1>
        <div className="mt-3 font-body text-sm text-charcoal">{children}</div>
      </div>
    </main>
  )
}

const settingsLink = (
  <Link href="/account/notifications" className="font-semibold text-brand-black underline underline-offset-2">
    Notifications
  </Link>
)

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const query = await searchParams
  const status = one(query.status)
  const pref = one(query.k)
  const noun = isNotifyPref(pref) ? PREF_NOUN[pref] : 'these emails'

  if (status === 'done') {
    return (
      <Frame heading="You're Unsubscribed">
        <p>We won&apos;t send you {noun} again. You can turn it back on any time in {settingsLink}.</p>
      </Frame>
    )
  }
  if (status === 'error') {
    return (
      <Frame heading="That Didn't Work">
        <p>We couldn&apos;t save that just now. Please try the link again, or turn it off in {settingsLink}.</p>
      </Frame>
    )
  }

  const userId = one(query.u)
  const token = one(query.t)
  if (status === 'bad' || !unsubscribeTokenValid(userId, pref, token) || !isNotifyPref(pref) || !userId || !token) {
    return (
      <Frame heading="This Link Doesn't Work">
        <p>Sign in and turn off any email in {settingsLink}.</p>
      </Frame>
    )
  }

  return (
    <Frame heading="Unsubscribe">
      <p>Stop getting {noun}? Your other emails stay as they are.</p>
      <form method="post" action="/api/email/unsubscribe" className="mt-6">
        <input type="hidden" name="u" value={userId} />
        <input type="hidden" name="k" value={pref} />
        <input type="hidden" name="t" value={token} />
        <input type="hidden" name="from" value="page" />
        <button
          type="submit"
          className="rounded-full bg-brand-black px-5 py-2.5 font-subhead text-sm font-semibold text-gold hover:bg-charcoal"
        >
          Unsubscribe
        </button>
      </form>
    </Frame>
  )
}
