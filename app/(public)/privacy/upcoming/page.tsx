import type { Metadata } from 'next'
import { isFeatureEnabled } from '@/lib/env'
import { permanentRedirect } from 'next/navigation'
import { discoverForYouOn } from '@/lib/discover/flag'
import { PolicyUpdateBanner } from '@/components/legal/PolicyUpdateBanner'
import { isPolicyUpdateInEffect } from '@/lib/legal/policyUpdate'
import { PrivacyPolicy } from '../PrivacyPolicy'
import { isShopSelling } from '@/lib/marketplace/purchasable'

export const metadata: Metadata = {
  title: 'Updated Privacy Policy',
  description: "The BLACQList's updated Privacy Policy, before it takes effect.",
  robots: { index: false, follow: true },
}

export const revalidate = 3600

// The notice email links here. Once the update is in effect, /privacy shows
// the same text, so this page sends readers there.
export default function UpcomingPrivacyPage() {
  if (isPolicyUpdateInEffect()) permanentRedirect('/privacy')
  return (
    <PrivacyPolicy
      version="next"
      meaningSearch={isFeatureEnabled('semanticSearch')}
      shopCart={isShopSelling()}
      shopStores={isFeatureEnabled('marketplaceOpen')}
      shopLists={isFeatureEnabled('marketplaceOpen')}
      discoverCity={discoverForYouOn()}
      notice={<PolicyUpdateBanner kind="preview" docName="Privacy Policy" href="/privacy" />}
    />
  )
}
