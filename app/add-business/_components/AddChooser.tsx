import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

interface Choice {
  href: string
  title: string
  body: string
  badge?: string
}

/**
 * "What Are You Adding?" (ticket 322), the first step of /add-business when
 * nothing says which kind of page yet.
 *
 * [Decision — founder, 2026-12-06, 2A] Someone hired by clients to make work
 * is a Business. Someone who builds their own audience and partners with
 * brands is a Creator. Something with a date is an Event, which needs Growth
 * and up and shows only while event posting is open.
 *
 * Plain links, so each choice is a URL that can be shared or bookmarked
 * (`?as=business`, `?as=creator`, `/add-event`).
 */
export function AddChooser({ showEvent }: { showEvent: boolean }) {
  const choices: Choice[] = [
    {
      href: '/add-business?as=business',
      title: 'A Business',
      body: 'A shop, restaurant, service, professional, creative, maker or vendor.',
      badge: 'Most People Pick This',
    },
    {
      href: '/add-business?as=creator',
      title: 'A Creator Page',
      body: 'You make content and partner with brands. You add your own page; 18 and over.',
    },
    ...(showEvent
      ? [
          {
            href: '/add-event',
            title: 'An Event',
            body: 'Something with a date: a market, class, show or pop-up.',
            badge: 'Growth and Up',
          },
        ]
      : []),
  ]

  return (
    <ul className="grid max-w-[640px] gap-3" aria-label="What are you adding?">
      {choices.map((c) => (
        <li key={c.href}>
          <Link
            href={c.href}
            className="group flex min-h-20 items-center gap-4 rounded-xl border border-charcoal/20 bg-white px-5 py-4 transition-colors hover:border-brand-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
          >
            <span className="flex-1">
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-headline text-xl text-brand-black">{c.title}</span>
                {c.badge && (
                  <span className="rounded-full border border-amber/40 px-2.5 py-0.5 font-subhead text-sm font-semibold text-amber">
                    {c.badge}
                  </span>
                )}
              </span>
              <span className="mt-1 block font-body text-base leading-relaxed text-charcoal">
                {c.body}
              </span>
            </span>
            <ArrowRight
              className="size-5 shrink-0 text-charcoal transition-colors group-hover:text-brand-black"
              aria-hidden="true"
            />
          </Link>
        </li>
      ))}
    </ul>
  )
}
