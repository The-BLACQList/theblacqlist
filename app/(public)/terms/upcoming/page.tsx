import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { PolicyUpdateBanner } from '@/components/legal/PolicyUpdateBanner'
import { IMPORT_UPDATE, isImportUpdateInEffect } from '@/lib/legal/policyUpdate'
import { TermsOfService } from '../TermsOfService'

export const metadata: Metadata = {
  title: 'Updated Terms of Service',
  description: "The BLACQList's updated Terms of Service, before they take effect.",
  robots: { index: false, follow: true },
}

export const revalidate = 3600

// The notice email links here. Once the update is in effect, /terms shows
// the same text, so this page sends readers there.
export default function UpcomingTermsPage() {
  // Temporary, so the next dated update can use this address again.
  if (isImportUpdateInEffect()) redirect('/terms')
  return (
    <TermsOfService
      version="next"
      importUpdate
      notice={
        <PolicyUpdateBanner
          kind="preview"
          docName="Terms of Service"
          href="/terms"
          effectiveOnLabel={IMPORT_UPDATE.effectiveOnLabel}
        />
      }
    />
  )
}
