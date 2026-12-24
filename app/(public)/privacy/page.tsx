import type { Metadata } from 'next'
import { isFeatureEnabled } from '@/lib/env'
import { discoverForYouOn } from '@/lib/discover/flag'
import { PolicyUpdateBanner } from '@/components/legal/PolicyUpdateBanner'
import { IMPORT_UPDATE, isImportUpdateInEffect, livePolicyVersion } from '@/lib/legal/policyUpdate'
import { PrivacyPolicy } from './PrivacyPolicy'

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'How The BLACQList collects, uses, and protects your personal information.',
  robots: { index: true, follow: true },
}

// Re-render hourly so the page switches to the updated text on its own once
// it takes effect (POLICY_PAGE_REVALIDATE_SECONDS in lib/legal/policyUpdate.ts).
export const revalidate = 3600

export default function PrivacyPage() {
  // Ticket 475: today's text and a banner until the fuller-import update's date.
  const inEffect = isImportUpdateInEffect()
  return (
    <PrivacyPolicy
      version={livePolicyVersion()}
      importUpdate={inEffect}
      meaningSearch={isFeatureEnabled('semanticSearch')}
      discoverCity={discoverForYouOn()}
      habitEmails={isFeatureEnabled('habits')}
      notice={
        inEffect ? undefined : (
          <PolicyUpdateBanner
            kind="coming"
            docName="Privacy Policy"
            href="/privacy/upcoming"
            effectiveOnLabel={IMPORT_UPDATE.effectiveOnLabel}
          />
        )
      }
    />
  )
}
