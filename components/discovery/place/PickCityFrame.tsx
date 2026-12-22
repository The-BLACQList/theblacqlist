import type { ReactNode, Ref } from 'react'

import { TYPE } from '@/components/account/refresh/look'
import { Container } from '@/components/layout/container'
import { cn } from '@/lib/utils'

export const CITY_CHIP =
  'inline-flex min-h-11 items-center whitespace-nowrap rounded-full border border-[#85838A] bg-white px-4 font-subhead text-sm font-semibold text-brand-black transition-colors hover:border-ground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ground aria-disabled:opacity-60'

/** The Pick Your City box (ticket 445) around its choices, the same size while it loads as after. */
export function PickCityFrame({
  title = 'Pick Your City',
  line = 'See places there first. Or use your location.',
  headingRef,
  children,
}: {
  title?: string
  line?: string
  headingRef?: Ref<HTMLHeadingElement>
  children?: ReactNode
}) {
  return (
    <Container className="pt-4">
      <section
        id="pick-city"
        aria-labelledby="pick-city-heading"
        className="rounded-2xl border border-[#E7E6EB] bg-white p-4 md:p-6"
      >
        <h2
          id="pick-city-heading"
          ref={headingRef}
          tabIndex={-1}
          aria-describedby="pick-city-line"
          className={cn(TYPE.cardTitle, 'rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ground')}
        >
          {title}
        </h2>
        <p id="pick-city-line" className={cn(TYPE.body, 'mt-1')}>
          {line}
        </p>
        {children ?? (
          <div aria-hidden="true">
            {/* The real words, unseen, so the chips wrap where the real ones will. */}
            <div className="mt-3 flex flex-wrap gap-2">
              {['Atlanta', 'Washington, DC', 'Houston', 'Chicago', 'More Cities'].map((name, i, all) => (
                <span
                  key={name}
                  className={cn(CITY_CHIP, 'border-transparent bg-pale-lavender text-transparent', i === all.length - 1 && 'pr-[38px]')}
                >
                  {name}
                </span>
              ))}
            </div>
            <div className="mt-1.5 h-11" />
          </div>
        )}
      </section>
    </Container>
  )
}
