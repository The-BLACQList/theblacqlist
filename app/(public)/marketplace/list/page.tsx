import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { ShopMyList } from '@/components/marketplace/list/ShopMyList'
import { LIST_COPY } from '@/components/marketplace/list/copy'
import { isFeatureEnabled } from '@/lib/env'

// Ticket 218: Shop My List. The shopper's working list (kept on their
// device, 215) checked by Cue and grouped by where they'll buy each item.
// Everything runs in the browser against POST /api/cue/list; this page only
// checks the flags. Each list is personal, so it's never indexed.

export const metadata: Metadata = {
  title: 'Shop My List | Shop',
  robots: { index: false, follow: false },
}

export default function ShopMyListPage() {
  if (!isFeatureEnabled('marketplaceOpen') || !isFeatureEnabled('aiAssistant')) notFound()
  return (
    <div className="min-h-screen bg-cream">
      <div className="mx-auto max-w-3xl px-4 py-6 md:px-6 md:py-8">
        <nav aria-label="Breadcrumb" className="mb-4">
          <ol className="flex flex-wrap items-center gap-1.5 font-body text-sm text-charcoal-soft">
            <li>
              <Link
                href="/marketplace"
                className="rounded-sm hover:text-brand-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
              >
                Shop
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="text-brand-black">
              {LIST_COPY.crumb}
            </li>
          </ol>
        </nav>
        <ShopMyList />
      </div>
    </div>
  )
}
