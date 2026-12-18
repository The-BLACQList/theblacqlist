import { Loader2 } from 'lucide-react'

import { Skeleton } from '@/components/ui/skeleton'

/**
 * Seller pages under /dashboard. Founder walk 2026-12-17: a tap that took a few
 * seconds, like Add Product or Shop Settings, showed nothing until the next
 * page arrived, so it was hard to tell it had worked. This shows at once.
 */
export default function DashboardLoading() {
  return (
    <div className="max-w-5xl space-y-6" aria-busy="true" data-testid="dashboard-loading">
      <div className="flex items-center gap-3">
        <Loader2 className="size-5 shrink-0 animate-spin text-amber" aria-hidden="true" />
        <p role="status" className="font-subhead text-base font-semibold text-brand-black">
          Loading
        </p>
      </div>
      <div className="space-y-3 rounded-2xl border border-charcoal/10 bg-white p-5">
        <Skeleton className="h-6 w-48 bg-charcoal/8" />
        <Skeleton className="h-4 w-full max-w-md bg-charcoal/6" />
        <Skeleton className="h-4 w-2/3 max-w-sm bg-charcoal/6" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-28 rounded-2xl bg-charcoal/6" />
        <Skeleton className="h-28 rounded-2xl bg-charcoal/6" />
      </div>
    </div>
  )
}
