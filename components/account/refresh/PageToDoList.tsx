import Link from 'next/link'
import { Check, ChevronRight } from 'lucide-react'

import { actionName, CARD_RADIUS, FOCUS_RING, TARGET, TILE_RADIUS } from '@/components/account/refresh/look'
import { ProgressBar } from '@/components/account/refresh/ProgressBar'
import { SectionHeading } from '@/components/account/refresh/SectionHeading'
import type { PageToDos } from '@/lib/listings/pageToDos'

/**
 * Founder 12-19: "I don't want to have to guess what else is left to do as a
 * page owner." Every open item on the page's plan-aware Page Strength list,
 * each a link to the card it is filled in (the edit page opens on that tab).
 * Done items sit below, also links, marked Done in words. Nothing a plan
 * can't reach is listed.
 */
export function PageToDoList({
  id,
  title,
  pageName,
  todos,
  bar = true,
}: {
  id: string
  title: string
  /** Carried in each link's name, so two pages' lists never sound the same (A5). */
  pageName: string
  todos: PageToDos
  /** False where the bar already shows nearby (the no-cover slot, 412). */
  bar?: boolean
}) {
  const left = todos.open.length
  const sub =
    left === 0
      ? 'Your page is complete. Nothing left to do.'
      : `${left} left. Each one opens the spot to fill it in.`

  return (
    <section
      aria-labelledby={id}
      data-testid="page-todos"
      className={`grid gap-4 border border-[#E7E6EB] bg-white p-5 md:p-8 ${CARD_RADIUS}`}
    >
      <SectionHeading id={id} title={title} sub={sub} action={{ href: todos.editHref, label: 'Edit Page' }} />
      {bar && <ProgressBar done={todos.doneCount} total={todos.total} label="Your Page" />}

      {left > 0 && (
        <ul className="grid gap-2" data-testid="page-todos-open">
          {todos.open.map((t) => (
            <li key={t.id}>
              <Link
                href={t.href}
                aria-label={actionName(t.label, pageName)}
                className={`flex min-h-11 items-center justify-between gap-3 border border-[#E7E6EB] bg-white px-4 py-3 transition-colors hover:border-ground ${TILE_RADIUS} ${FOCUS_RING}`}
              >
                <span className="grid min-w-0 gap-0.5">
                  <span className="font-subhead text-base font-semibold text-ink">{t.label}</span>
                  <span className="font-subhead text-[13px] text-charcoal">In {t.area}</span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-ink" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {todos.done.length > 0 && (
        <details className="group" data-testid="page-todos-done">
          <summary
            className={`${TARGET} cursor-pointer font-subhead text-sm font-semibold text-amber underline-offset-4 hover:underline ${FOCUS_RING}`}
          >
            Done ({todos.done.length})
          </summary>
          <ul className="mt-1 grid gap-1">
            {todos.done.map((t) => (
              <li key={t.id}>
                <Link
                  href={t.href}
                  aria-label={actionName(`${t.label}, Done`, pageName)}
                  className={`flex min-h-11 items-center gap-2 px-1 font-subhead text-sm text-charcoal underline-offset-4 hover:text-ink hover:underline ${FOCUS_RING}`}
                >
                  <Check className="size-4 shrink-0 text-ink" aria-hidden="true" />
                  <span>{t.label}</span>
                  <span className="text-[13px] font-semibold text-ink">Done</span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
