import type { ReactNode } from 'react'

import { TYPE } from '@/components/account/refresh/look'
import { Container } from '@/components/layout/container'
import { cn } from '@/lib/utils'

/** The Tune box around its chips, the same size while it loads as after. */
export function TuneFrame({ count = 0, children }: { count?: number; children?: ReactNode }) {
  return (
    <Container className="pt-4">
      <section
        id="tune-discover"
        aria-labelledby="tune-discover-heading"
        className="rounded-2xl border border-[#E7E6EB] bg-white p-4 md:p-6"
      >
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="tune-discover-heading" className={TYPE.cardTitle}>
            Tune Your Discover
          </h2>
          {count > 0 && <p className={cn(TYPE.meta, 'shrink-0 tabular-nums')}>{count} Picked</p>}
        </div>
        <p id="tune-discover-hint" className={cn(TYPE.body, 'mt-1')}>
          Pick a few and this page fits what you like.
        </p>
        {children ?? (
          <div aria-hidden="true" className="mt-3 flex h-11 gap-2 overflow-hidden">
            {[150, 184, 172, 140, 190, 160, 150].map((width, i) => (
              <div key={i} className="shrink-0 rounded-full bg-pale-lavender" style={{ width }} />
            ))}
          </div>
        )}
      </section>
    </Container>
  )
}
