import Link from 'next/link'
import { ChevronRight } from 'lucide-react'

import { CARD_RADIUS, FOCUS_RING, TARGET } from '@/components/account/refresh/look'
import { PageToDoList } from '@/components/account/refresh/PageToDoList'
import { SectionHeading } from '@/components/account/refresh/SectionHeading'
import { OwnerSwitch } from '@/components/account/refresh/owner/OwnerSwitch'
import type { NeedsYouItem } from '@/lib/dashboard/home'
import type { PageToDos } from '@/lib/listings/pageToDos'

/**
 * Ticket 412 (Blend 1): Then, When You Have Time. The Needs You items that
 * aren't One Thing Today, each linked to its area page; then Your Page, every
 * open item linked to its edit card (founder 12-19: no guessing what's left).
 * It ends, with a Business Home link.
 *
 * Founder 12-20: not too long. The step One Thing Today names is left out,
 * the next THEN_SHOW show, and the rest fold under "See N More Steps".
 */
export const THEN_SHOW = 3

export function ThenWhenYouHaveTime({
  pageName,
  items,
  todos,
  o1Hidden,
  coverShown,
  leaveOut,
}: {
  pageName: string
  items: NeedsYouItem[]
  /** Null on a failed read. */
  todos: PageToDos | null
  o1Hidden: boolean
  /** With a cover, the O1 bar shows here; with none it is in the cover slot. */
  coverShown: boolean
  /** The to-do One Thing Today already names, so it isn't said twice. */
  leaveOut?: string
}) {
  const showList = !o1Hidden && todos !== null && todos.open.some((t) => t.id !== leaveOut)
  return (
    <section aria-labelledby="then-heading" className="grid gap-4" data-testid="then-when">
      <SectionHeading id="then-heading" title="Then, When You Have Time" />
      {items.length > 0 && (
        <ul className={`m-0 list-none divide-y divide-[#E7E6EB] border border-[#E7E6EB] bg-white p-0 ${CARD_RADIUS}`} data-testid="then-needs">
          {items.map((n) => (
            <li key={n.key}>
              <Link href={n.href} className={`group flex min-h-14 items-center gap-3 px-4 py-3 md:px-5 ${FOCUS_RING}`}>
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="font-subhead text-[15px] font-semibold text-ink group-hover:underline underline-offset-4">{n.label}</span>
                  <span className="font-subhead text-[13px] text-charcoal">{n.detail}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-ink" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {showList && (
        <div className="grid gap-1">
          <PageToDoList id="your-page" title="Your Page" pageName={pageName} todos={todos} bar={coverShown} show={THEN_SHOW} leaveOut={leaveOut} />
          <div className="flex justify-end">
            <OwnerSwitch block="o1" hide label="Hide the Checklist" />
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-hairline pt-3">
        <p className="font-subhead text-sm text-charcoal" data-testid="then-end">
          That&apos;s everything for today.
        </p>
        <Link
          href="/dashboard"
          className={`${TARGET} gap-1 font-subhead text-sm font-semibold text-amber underline-offset-4 hover:underline ${FOCUS_RING}`}
        >
          Business Home
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
        {o1Hidden && <OwnerSwitch block="o1" hide={false} label="Show the Checklist" />}
      </div>
    </section>
  )
}
