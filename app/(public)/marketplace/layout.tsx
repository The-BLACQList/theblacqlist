import type { ReactNode } from 'react'

import { DepartmentBar } from '@/components/marketplace/home/DepartmentBar'
import { MyStoresChip } from '@/components/marketplace/myStores/MyStoresChip'
import { MyStoresSheet } from '@/components/marketplace/myStores/MyStoresSheet'
import { isFeatureEnabled } from '@/lib/env'

// Every Shop page opens with one white bar under the site header: the
// department bar (ticket 215), which scrolls sideways on its own, and the My
// Stores chip on the right (ticket 214). The My Stores sheet is mounted once
// here. All of it waits for FEATURE_MARKETPLACE_OPEN.
export default function MarketplaceLayout({ children }: { children: ReactNode }) {
  if (!isFeatureEnabled('marketplaceOpen')) return children
  return (
    <>
      <div className="border-b border-charcoal/10 bg-white">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-2 py-1 md:px-4 lg:px-6">
          <DepartmentBar className="flex-1" />
          <div className="max-w-[45%] shrink-0 py-1">
            <MyStoresChip />
          </div>
        </div>
      </div>
      {children}
      <MyStoresSheet />
    </>
  )
}
