import Link from 'next/link'

import { FOCUS_RING, TARGET } from '@/components/account/refresh/look'

/**
 * Ticket 408, Creative A4: every round 3 section starts with a real h2, so
 * heading navigation reaches it (the no-cover O1 slot included). An optional
 * sub line and one link on the right ("See More"), whose name carries the
 * section so two "See More" links never sound the same (A5).
 */
export function SectionHeading({
  id,
  title,
  sub,
  action,
}: {
  id: string
  title: string
  sub?: string
  action?: { href: string; label: string }
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
      <div className="min-w-0">
        <h2 id={id} className="font-headline text-[24px] leading-tight text-ink md:text-[28px]">
          {title}
        </h2>
        {sub && <p className="mt-1 font-subhead text-sm text-charcoal">{sub}</p>}
      </div>
      {action && (
        <Link
          href={action.href}
          aria-label={`${action.label}: ${title}`}
          className={`${TARGET} font-subhead text-sm font-semibold text-amber underline-offset-4 hover:underline ${FOCUS_RING}`}
        >
          {action.label}
        </Link>
      )}
    </div>
  )
}
