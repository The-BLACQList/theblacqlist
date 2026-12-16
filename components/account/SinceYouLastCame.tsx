import Link from 'next/link'
import { ChevronRight, Sparkles } from 'lucide-react'

import { SINCE_KIND_LABEL, type SinceLastCame } from '@/lib/account/sinceLastCame'

/**
 * Ticket 382 (My Account H5): what changed at places the member saved since
 * their last visit. Five rows at most; nothing renders when nothing is new.
 * No "more" link: a note, not a feed. Behind FEATURE_ACCOUNT_HOME.
 */
export function SinceYouLastCame({ since }: { since: SinceLastCame }) {
  if (since.items.length === 0) return null
  return (
    <section aria-labelledby="since-heading" className="rounded-2xl border border-charcoal/10 bg-white p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-amber-700" aria-hidden="true" />
          <h2 id="since-heading" className="font-headline text-lg text-brand-black">
            Since You Last Came
          </h2>
        </div>
        <p className="font-subhead text-xs text-charcoal-soft">{since.label}</p>
      </div>
      <ul className="divide-y divide-charcoal/10">
        {since.items.map((item) => (
          <li key={item.key}>
            <Link href={item.href} className="flex min-h-11 items-center gap-3 py-3 hover:text-amber">
              <span className="min-w-0 flex-1">
                <span className="block font-subhead text-[11px] font-bold uppercase tracking-[0.08em] text-amber-700">
                  {SINCE_KIND_LABEL[item.kind]}
                </span>
                <span className="block truncate font-subhead text-sm font-semibold text-brand-black">{item.title}</span>
                <span className="block truncate font-body text-xs text-charcoal-soft">{item.byline}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-charcoal-soft" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
