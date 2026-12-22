import type { ReactNode } from 'react'

import { Container } from '@/components/layout/container'

/** The place line's row under the Discover tabs. Empty, it holds the line's space while the city is read. */
export function PlaceBar({ children }: { children?: ReactNode }) {
  return (
    <div className="border-b border-[#E7E6EB] bg-white" data-place-line="">
      <Container className="flex min-h-[52px] flex-wrap items-center justify-between gap-x-3">{children}</Container>
    </div>
  )
}
