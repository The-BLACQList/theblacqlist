import Link from 'next/link'
import { Check, ChevronRight } from 'lucide-react'

import { actionName, CARD_RADIUS, FOCUS_RING, TARGET, TILE_RADIUS } from '@/components/account/refresh/look'
import { ProgressBar } from '@/components/account/refresh/ProgressBar'
import { SectionHeading } from '@/components/account/refresh/SectionHeading'
import type { PageToDo, PageToDos } from '@/lib/listings/pageToDos'

/**
 * Founder 12-19: "I don't want to have to guess what else is left to do as a
 * page owner." Every open item on the page's plan-aware Page Strength list,
 * each a link to the card it is filled in (the edit page opens on that tab).
 * Done items sit below, also links, marked Done in words. Nothing a plan
 * can't reach is listed.
 *
 * Founder 12-20: "make sure the When You Have Time list is not too long and
 * overwhelming." With `show`, only the next few open rows are out; the rest
 * fold under "See N More Steps" (still links, so nothing is guessed at).
 * `leaveOut` drops the step One Thing Today already names above.
 */
export function PageToDoList({
  id,
  title,
  pageName,
  todos,
  bar = true,
  show,
  leaveOut,
  plusLabel = false,
}: {
  id: string
  title: string
  /** Carried in each link's name, so two pages' lists never sound the same (A5). */
  pageName: string
  todos: PageToDos
  /** False where the bar already shows nearby (the no-cover slot, 412). */
  bar?: boolean
  /** How many open rows show before the rest fold away. All when unset. */
  show?: number
  /** An open item's id already shown elsewhere on the page (One Thing Today). */
  leaveOut?: string
  /** Founder 12-21 (Owner Home): the fold reads "+N More", in ink. Old text when unset. */
  plusLabel?: boolean
}) {
  const left = todos.open.length
  const listed = todos.open.filter((t) => t.id !== leaveOut)
  const above = listed.length < left
  const cut = show === undefined ? listed.length : Math.max(1, show)
  const first = listed.slice(0, cut)
  const rest = listed.slice(cut)
  const sub =
    left === 0
      ? 'Your page is complete. Nothing left to do.'
      : `${left} left.${above ? " Today's is above." : ''} ${
          rest.length > 0 ? `Here ${first.length === 1 ? 'is the next one' : `are the next ${first.length}`}.` : 'Each one opens the spot to fill it in.'
        }`

  return (
    <section
      aria-labelledby={id}
      data-testid="page-todos"
      className={`grid gap-4 border border-[#E7E6EB] bg-white p-5 md:p-8 ${CARD_RADIUS}`}
    >
      <SectionHeading id={id} title={title} sub={sub} action={{ href: todos.editHref, label: 'Edit Page' }} />
      {bar && <ProgressBar done={todos.doneCount} total={todos.total} label="Your Page" />}

      {first.length > 0 && (
        <ul className="grid gap-2" data-testid="page-todos-open">
          {first.map((t) => (
            <OpenRow key={t.id} todo={t} pageName={pageName} />
          ))}
        </ul>
      )}

      {rest.length > 0 && (
        <details className="group" data-testid="page-todos-more">
          <summary
            className={`${TARGET} cursor-pointer font-subhead text-sm font-semibold ${plusLabel ? 'text-ink' : 'text-amber'} underline-offset-4 hover:underline ${FOCUS_RING}`}
          >
            {plusLabel ? `+${rest.length} More` : `See ${rest.length} More ${rest.length === 1 ? 'Step' : 'Steps'}`}
          </summary>
          <ul className="mt-2 grid gap-2">
            {rest.map((t) => (
              <OpenRow key={t.id} todo={t} pageName={pageName} />
            ))}
          </ul>
        </details>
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

function OpenRow({ todo, pageName }: { todo: PageToDo; pageName: string }) {
  return (
    <li>
      <Link
        href={todo.href}
        aria-label={actionName(todo.label, pageName)}
        className={`flex min-h-11 items-center justify-between gap-3 border border-[#E7E6EB] bg-white px-4 py-3 transition-colors hover:border-ground ${TILE_RADIUS} ${FOCUS_RING}`}
      >
        <span className="grid min-w-0 gap-0.5">
          <span className="font-subhead text-base font-semibold text-ink">{todo.label}</span>
          <span className="font-subhead text-[13px] text-charcoal">In {todo.area}</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-ink" aria-hidden="true" />
      </Link>
    </li>
  )
}
