import { isFeatureEnabled } from '@/lib/env'
import { createClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { wantsCountedEmail } from '@/lib/spend/receipt-emails'
import { readShowProgress } from '@/lib/account/yourMonthData'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import {
  DeleteAccountCard,
  NotificationsLinkCard,
  PrivacyCard,
  ProfileForm,
  ReceiptEmailsCard,
  SETTINGS_PAGE,
} from '@/components/signed-in/member/SettingsView'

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

  // Ticket 420: the Forms template.
  // The new form opens filled in with what the member already saved.
  const { data: profile } = user
    ? await supabase.from('profiles').select('display_name, bio, website_url').eq('id', user.id).maybeSingle()
    : { data: null }
  return (
    <main>
      <div className={SETTINGS_PAGE} data-testid="settings-view">
        <PageHeader eyebrow="My Account" title="Account Settings" />
        <ProfileForm
          initial={{
            displayName: profile?.display_name ?? '',
            bio: profile?.bio ?? '',
            websiteUrl: profile?.website_url ?? '',
          }}
        />
        <ReceiptEmailsCard initialOn={countedEmailsOn} />
        {progress && <PrivacyCard initialOn={progress.show} />}
        {isFeatureEnabled('habits') && <NotificationsLinkCard />}
        <DeleteAccountCard />
      </div>
    </main>
  )
}
