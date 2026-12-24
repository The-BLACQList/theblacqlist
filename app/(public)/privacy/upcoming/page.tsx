import type { Metadata } from 'next'
import { isFeatureEnabled } from '@/lib/env'
import { redirect } from 'next/navigation'
import { discoverForYouOn } from '@/lib/discover/flag'
import { PolicyUpdateBanner } from '@/components/legal/PolicyUpdateBanner'
import { IMPORT_UPDATE, isImportUpdateInEffect } from '@/lib/legal/policyUpdate'
import { PrivacyPolicy } from '../PrivacyPolicy'

export const metadata: Metadata = {
  title: 'Updated Privacy Policy',
  description: "The BLACQList's updated Privacy Policy, before it takes effect.",
  robots: { index: false, follow: true },
}

export const revalidate = 3600

// The notice email links here. Once the update is in effect, /privacy shows
// the same text, so this page sends readers there.
export default function UpcomingPrivacyPage() {
  // Temporary, so the next dated update can use this address again.
  if (isImportUpdateInEffect()) redirect('/privacy')
  return (
    <PrivacyPolicy
      version="next"
      importUpdate
      meaningSearch={isFeatureEnabled('semanticSearch')}
      discoverCity={discoverForYouOn()}
      habitEmails={isFeatureEnabled('habits')}
      notice={
        <PolicyUpdateBanner
          kind="preview"
          docName="Privacy Policy"
          href="/privacy"
          effectiveOnLabel={IMPORT_UPDATE.effectiveOnLabel}
        />
      }
    />
  )
}
