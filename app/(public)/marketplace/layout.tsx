import { Suspense, type ReactNode } from 'react'

import { DepartmentBar } from '@/components/marketplace/home/DepartmentBar'
import { ShopSearchBox, ShopSearchForm } from '@/components/marketplace/home/ShopSearchBox'
import { MyStoresChip } from '@/components/marketplace/myStores/MyStoresChip'
import { MyStoresSheet } from '@/components/marketplace/myStores/MyStoresSheet'
import { isFeatureEnabled } from '@/lib/env'

// Every Shop page opens with one white bar under the site header. Track 3 (C
// base, B search): the My Stores chip (ticket 214) and the Shop search on top,
// then the department bar (ticket 215), which scrolls sideways on its own. The
// My Stores sheet is mounted once here. All of it waits for
// FEATURE_MARKETPLACE_OPEN.
export default function MarketplaceLayout({ children }: { children: ReactNode }) {
  if (!isFeatureEnabled('marketplaceOpen')) return children
  return (
    <>
      <div className="border-b border-charcoal/10 bg-white">
        <div className="mx-auto max-w-7xl px-3 pt-2.5 md:px-5 lg:px-7">
          {/* On a phone the search gets its own full row and the chip sits under it. */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Suspense fallback={<ShopSearchForm value="" className="w-full sm:order-2 sm:flex-1" />}>
              <ShopSearchBox className="w-full sm:order-2 sm:flex-1" />
            </Suspense>
            <div className="flex min-w-0 sm:order-1 sm:max-w-[45%] sm:shrink-0">
              <MyStoresChip />
            </div>
          </div>
        </div>
        <div className="mx-auto max-w-7xl px-2 md:px-4 lg:px-6">
          <DepartmentBar />
        </div>
      </div>
      {children}
      <MyStoresSheet />
    </>
  )
}
