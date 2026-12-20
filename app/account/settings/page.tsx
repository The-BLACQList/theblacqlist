import Link from 'next/link'
import { ChevronRight } from 'lucide-react'

import { isFeatureEnabled } from '@/lib/env'
import { createClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { wantsCountedEmail } from '@/lib/spend/receipt-emails'
import { readShowProgress } from '@/lib/account/yourMonthData'
import { AccountSettingsForm } from './AccountSettingsForm'
import { PrivacySection } from './PrivacySection'
import { ReceiptEmailsSection } from './ReceiptEmailsSection'

/**
 * Account settings. The profile form and the danger zone are client-side; this
 * server shell reads the receipt email switch (ticket 165) so it opens in the
 * right position. The account layout has already sent signed-out visitors away.
 * Ticket 413: Privacy holds Progress and Stamps, with FEATURE_ACCOUNT_REFRESH
 * on; a failed read leaves the section out rather than show a wrong state.
 */
export default async function AccountSettingsPage() {
  const [supabase, user] = await Promise.all([createClient(), getRequestUser()])

  let countedEmailsOn = true
  if (user) {
    const { data, error } = await supabase
      .from('profiles')
      .select('receipt_counted_emails')
      .eq('id', user.id)
      .maybeSingle()
    // Same rule as the send: a failed read shows the switch on.
    countedEmailsOn = wantsCountedEmail(error ? null : data)
  }
  const progress = user && isFeatureEnabled('accountRefresh') ? await readShowProgress(supabase, user.id) : null

  return (
    <AccountSettingsForm>
      <ReceiptEmailsSection initialOn={countedEmailsOn} />
      {progress && <PrivacySection initialOn={progress.show} />}
      {/* Ticket 361: the habit email switches live on their own page. */}
      {isFeatureEnabled('habits') && (
        <Link
          href="/account/notifications"
          className="flex items-center justify-between rounded-2xl border border-charcoal/10 bg-white p-6 hover:border-charcoal/30"
        >
          <span>
            <span className="block font-headline text-lg text-brand-black">Notifications</span>
            <span className="mt-1 block font-body text-xs text-charcoal-soft">
              Pick the emails you want, like the Weekly Edit.
            </span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-charcoal-soft" aria-hidden="true" />
        </Link>
      )}
    </AccountSettingsForm>
  )
}
