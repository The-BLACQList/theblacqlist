import type { Metadata } from 'next'
import { PolicyUpdateBanner } from '@/components/legal/PolicyUpdateBanner'
import { IMPORT_UPDATE, isImportUpdateInEffect, livePolicyVersion } from '@/lib/legal/policyUpdate'
import { TermsOfService } from './TermsOfService'

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: 'The terms governing your use of The BLACQList platform.',
  robots: { index: true, follow: true },
}

// Re-render hourly so the page switches to the updated text on its own once
// it takes effect (POLICY_PAGE_REVALIDATE_SECONDS in lib/legal/policyUpdate.ts).
export const revalidate = 3600

export default function TermsPage() {
  // Ticket 475: today's text and a banner until the fuller-import update's date.
  const inEffect = isImportUpdateInEffect()
  return (
    <TermsOfService
      version={livePolicyVersion()}
      importUpdate={inEffect}
      notice={
        inEffect ? undefined : (
          <PolicyUpdateBanner
            kind="coming"
            docName="Terms of Service"
            href="/terms/upcoming"
            effectiveOnLabel={IMPORT_UPDATE.effectiveOnLabel}
          />
        )
      }
    />
  )
}
