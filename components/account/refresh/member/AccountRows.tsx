import Link from 'next/link'
import { ChevronRight } from 'lucide-react'

import { CARD_RADIUS, FOCUS_RING } from '@/components/account/refresh/look'
import { SectionHeading } from '@/components/account/refresh/SectionHeading'
import type { AccountRow } from '@/lib/account/refresh/member'

/**
 * Ticket 409 (round 3): Your Account as rows, replacing the round 2 tiles.
 * Each row a 44px link with its count or status; "None Yet" where empty.
 */
export function AccountRows({ rows, title = 'Your Account' }: { rows: AccountRow[]; title?: string }) {
  return (
    <section aria-labelledby="account-rows" className="grid gap-3" data-testid="account-rows">
      <SectionHeading id="account-rows" title={title} />
      <ul className={`m-0 list-none divide-y divide-[#E7E6EB] border border-[#E7E6EB] bg-white p-0 ${CARD_RADIUS}`}>
        {rows.map((r) => (
          <li key={r.href}>
            <Link
              href={r.href}
              className={`group flex min-h-14 items-center gap-3 px-4 py-2 md:px-5 ${FOCUS_RING}`}
            >
              <span className="min-w-0 flex-1 truncate font-subhead text-[15px] font-semibold text-ink group-hover:underline underline-offset-4">
                {r.title}
              </span>
              {r.meta && (
                <span className={`shrink-0 font-subhead text-sm ${r.strong ? 'font-semibold text-ink' : 'text-charcoal'}`}>{r.meta}</span>
              )}
              <ChevronRight className="size-4 shrink-0 text-ink" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
