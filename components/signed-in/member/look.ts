import { FOCUS_RING, TARGET } from '@/components/account/refresh/look'

/**
 * Ticket 419 (Signed-In Refresh): the member pages' buttons and links. These
 * pages draw their new view only while FEATURE_SIGNED_IN_REFRESH is on, so the
 * classes here are the new look itself, with no look-new: prefix.
 *
 * Board v3: Primary is Near-Black, 44px, fully round, Inter 600 (rule 11: one
 * per area). Secondary is white with the Edge border. A text link is Amber on
 * light (rule 7), underlined, and still a 44px target (Creative A2). Controls
 * are 16px, not the board's 15 (N2: no 15px step), as FilterTabs is.
 */
const BTN =
  'inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 font-subhead text-base font-semibold transition-colors'

export const BTN_PRIMARY = `${BTN} bg-ground text-white hover:bg-ink ${FOCUS_RING}`
export const BTN_SECONDARY = `${BTN} border border-[#85838A] bg-white text-ink hover:border-ink ${FOCUS_RING}`
export const TEXT_LINK = `${TARGET} justify-center font-subhead text-base font-semibold text-amber underline underline-offset-4 hover:text-ink ${FOCUS_RING}`

/** The column every member list page sits in. */
export const PAGE = 'mx-auto flex max-w-[960px] flex-col gap-6'

/** "Dec 14" this year, "Dec 14, 2025" before it. */
export function shortDate(iso: string, now: Date = new Date()): string {
  const d = new Date(iso)
  const sameYear = d.getUTCFullYear() === now.getUTCFullYear()
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  })
}
