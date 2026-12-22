import { notFound } from 'next/navigation'
import type { Metadata } from 'next'

import { isFeatureEnabled } from '@/lib/env'
import { NOTIFY_PREFS, PREF_COPY, type NotifyPref } from '@/lib/notify/kinds'
import { wantsCountedEmail } from '@/lib/spend/receipt-emails'
import { createClient } from '@/lib/supabase/server'

import { ReceiptEmailsSection } from '../settings/ReceiptEmailsSection'
import { NotificationSwitches } from './NotificationSwitches'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { NotificationsCard, ReceiptEmailsCard, SETTINGS_PAGE } from '@/components/signed-in/member/SettingsView'

// Ticket 361: every email switch in one place. The habit emails are opt-in and
// off by default (founder, 2026-12-15); the receipt switch (ticket 165) is the
// same one Settings shows. Behind FEATURE_HABITS. The account layout has
// already sent signed-out visitors away.

export const metadata: Metadata = { title: 'Notifications' }
export const dynamic = 'force-dynamic'

export default async function NotificationsPage() {
  if (!isFeatureEnabled('habits')) notFound()

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) notFound()

  const [prefsRead, profileRead, owned] = await Promise.all([
    supabase.from('notification_prefs').select('*').eq('user_id', user.id).maybeSingle(),
    supabase.from('profiles').select('receipt_counted_emails').eq('id', user.id).maybeSingle(),
    supabase
      .from('listings')
      .select('id', { count: 'exact', head: true })
      .eq('owner_user_id', user.id)
      .is('deleted_at', null),
  ])

  // A failed read shows every habit switch off: the truth for a new member,
  // and a member who flips one just saves it again.
  const row = prefsRead.error ? null : prefsRead.data
  const initial = Object.fromEntries(NOTIFY_PREFS.map((p) => [p, row?.[p] === true])) as Record<NotifyPref, boolean>
  const isOwner = (owned.count ?? 0) > 0 || Boolean(owned.error)
  // Ticket 378: Shop-only switches wait for the Shop (a switch already on stays
  // visible, so it can be turned off).
  const shopOpen = isFeatureEnabled('marketplaceOpen')
  // Ticket 414: the plan reminder comes with My Account round 3.
  const refreshOn = isFeatureEnabled('accountRefresh')
  const prefs = NOTIFY_PREFS.filter(
    (p) =>
      (!PREF_COPY[p].ownerOnly || isOwner || initial[p]) &&
      (!PREF_COPY[p].shopOnly || shopOpen || initial[p]) &&
      (p !== 'day_plan' || refreshOn || initial[p])
  )

  const countedOn = wantsCountedEmail(profileRead.error ? null : profileRead.data)

  // Ticket 420: the Forms template, only while FEATURE_SIGNED_IN_REFRESH is on.
  if (isFeatureEnabled('signedInRefresh')) {
    return (
      <main>
        <div className={SETTINGS_PAGE} data-testid="notifications-view">
          <PageHeader
            eyebrow="My Account"
            title="Notifications"
            sub="Pick the emails you want from The BLACQList. Account, order and safety emails always come."
            back={{ href: '/account/settings', label: 'Back to Settings' }}
          />
          <NotificationsCard prefs={prefs} initial={initial} />
          <ReceiptEmailsCard initialOn={countedOn} />
        </div>
      </main>
    )
  }

  return (
    <main>
      <div className="max-w-[720px] mx-auto">
        <h1 className="font-headline text-3xl text-brand-black mb-2">Notifications</h1>
        <p className="font-subhead text-sm text-charcoal-soft mb-8">
          Pick the emails you want from The BLACQList. Account, order and safety emails always come.
        </p>
        <NotificationSwitches prefs={prefs} initial={initial} />
        <ReceiptEmailsSection initialOn={wantsCountedEmail(profileRead.error ? null : profileRead.data)} />
      </div>
    </main>
  )
}
