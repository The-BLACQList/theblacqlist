import type { ReactNode } from 'react'

import { Container } from '@/components/layout/container'
import { cn } from '@/lib/utils'

/**
 * The place line's row under the Discover tabs. Empty, it holds the line's
 * space while the city is read. `tall` when a member's interests will have a
 * line of their own on phones.
 */
export function PlaceBar({ children, tall }: { children?: ReactNode; tall?: boolean }) {
  return (
    <div className="border-b border-[#E7E6EB] bg-white" data-place-line="">
      <Container className={cn('flex min-h-[52px] flex-wrap items-center justify-between gap-x-3', tall && 'max-md:min-h-[88px]')}>{children}</Container>
    </div>
  )
}
