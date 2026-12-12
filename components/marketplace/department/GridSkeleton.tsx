// Ticket 216: the department page while it loads. The count line, the sidebar
// on a wide screen and grey cards in the grid's own columns, so nothing jumps
// when the products land. No hooks: the page's Suspense fallback uses it too.

import { LOADING_LABEL } from './copy'

export const GRID_CLASS = 'grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 xl:grid-cols-4'

export function SkeletonCards({ count = 8 }: { count?: number }) {
  return (
    <div aria-hidden="true" className={`${GRID_CLASS} animate-pulse motion-reduce:animate-none`}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex flex-col gap-2">
          <div className="aspect-square rounded-2xl bg-charcoal/10" />
          <div className="h-4 w-3/4 rounded bg-charcoal/10" />
          <div className="h-3 w-1/2 rounded bg-charcoal/10" />
        </div>
      ))}
    </div>
  )
}

export function GridSkeleton() {
  return (
    <div aria-busy="true" data-testid="department-skeleton">
      <span className="sr-only" role="status">
        {LOADING_LABEL}
      </span>
      <div aria-hidden="true" className="mt-2 h-5 w-72 max-w-full animate-pulse rounded bg-charcoal/10 motion-reduce:animate-none" />
      <div className="mt-6 lg:grid lg:grid-cols-[232px_minmax(0,1fr)] lg:gap-8">
        <div aria-hidden="true" className="hidden animate-pulse flex-col gap-3 motion-reduce:animate-none lg:flex">
          {Array.from({ length: 9 }, (_, i) => (
            <div key={i} className={`h-5 rounded bg-charcoal/10 ${i % 4 === 0 ? 'w-1/2' : 'w-full'}`} />
          ))}
        </div>
        <SkeletonCards />
      </div>
    </div>
  )
}
