import Link from 'next/link'
import { Lock } from 'lucide-react'

import { CARD_RADIUS, FOCUS_RING } from '@/components/account/refresh/look'
import { BeenThere } from '@/components/account/refresh/member/BeenThere'
import type { YourMonth as YourMonthData } from '@/lib/account/yourMonth'

/**
 * Ticket 413 (round 3, G1): Your {Month}, private to the member. One row a
 * week: the place, "Your Pick, Dec 3", and either its flat Been There stamp or
 * "Been There?". Under the rows, one plain count, or nothing (none tried yet,
 * or 26 Dec to 1 Jan, R3). At most five rows, one stamp per row, each on its
 * own line with nothing drawn under the set (R5). Never on a business page,
 * never beside campaign content (R7). Progress and Stamps off: not rendered.
 */
export function YourMonth({ record }: { record: YourMonthData | null }) {
  if (!record || record.rows.length === 0) return null
  return (
    <section aria-labelledby="your-month" className="grid gap-4" data-testid="your-month">
      <div>
        <h2 id="your-month" className="font-headline text-[24px] leading-tight text-ink md:text-[28px]">
          {record.title}
        </h2>
        <p className="mt-1 inline-flex items-center gap-1.5 font-subhead text-sm text-charcoal">
          <Lock className="size-3.5" aria-hidden="true" />
          Private to You
        </p>
      </div>
      <ol className={`m-0 grid list-none gap-5 bg-white p-5 md:p-6 ${CARD_RADIUS} border border-[#E7E6EB]`}>
        {record.rows.map((row) => (
          <li key={row.key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2" data-testid="your-month-row">
            <div className="grid min-w-0 gap-0.5">
              <Link
                href={row.href}
                className={`inline-flex min-h-11 items-center font-headline text-[19px] leading-tight text-ink underline-offset-4 hover:underline ${FOCUS_RING}`}
              >
                {row.name}
              </Link>
              <p className="font-subhead text-sm text-charcoal">{row.pickLine}</p>
            </div>
            <BeenThere listingId={row.listingId} name={row.name} pickWeek={row.pickWeek} stamp={row.stamp} ask />
          </li>
        ))}
      </ol>
      {record.countLine && (
        <p className="font-subhead text-[15px] text-ink" data-testid="your-month-count">
          {record.countLine}
        </p>
      )}
    </section>
  )
}
