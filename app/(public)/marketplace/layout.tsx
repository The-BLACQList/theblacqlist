import type { ReactNode } from 'react'

import { MyStoresChip } from '@/components/marketplace/myStores/MyStoresChip'
import { MyStoresSheet } from '@/components/marketplace/myStores/MyStoresSheet'
import { isFeatureEnabled } from '@/lib/env'

// Ticket 214: the My Stores chip sits at the top of every Shop page, and the
// sheet is mounted once here. Both wait for FEATURE_MARKETPLACE_OPEN.
export default function MarketplaceLayout({ children }: { children: ReactNode }) {
  if (!isFeatureEnabled('marketplaceOpen')) return children
  return (
    <>
      <div className="border-b border-charcoal/10 bg-white">
        <div className="mx-auto flex max-w-7xl justify-end px-4 py-2 md:px-6 lg:px-8">
          <MyStoresChip />
        </div>
      </div>
      {children}
      <MyStoresSheet />
    </>
  )
}
