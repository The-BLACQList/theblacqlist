import { FOCUS_RING } from '@/components/account/refresh/look'

/**
 * Ticket 432: shared classes for the admin Shop pages (Product Review, Shop
 * Orders, Cases and Disputes, Stockists, Brand Directory).
 */

/** A link on its own line or in a row of links (rules 7 and 16). */
const LINK = `inline-flex min-h-11 min-w-11 items-center font-subhead font-semibold text-amber underline-offset-4 hover:text-amber hover:underline ${FOCUS_RING}`
export const MK_LINK = `${LINK} text-base`
/** The same link inside a line of small facts. */
export const MK_LINK_SM = `${LINK} text-sm`

/** A white card. */
export const MK_CARD = 'rounded-2xl border-[#E7E6EB]'

/** A box inside a card: the page's grey, no status hue (rule 9). */
export const MK_INSET =
  'rounded-xl bg-[#F4F4F7] p-4 text-base text-ink'

/** Page section heading, 28/24 (rule 3). */
export const MK_SECTION =
  'font-headline text-[24px] font-medium normal-case leading-[1.2] tracking-[0.02em] text-ink md:text-[28px]'

/** The heading of one card in a list, 20px. */
export const MK_CARD_TITLE =
  'font-headline text-[20px] font-medium normal-case leading-[1.25] tracking-normal text-ink [overflow-wrap:anywhere]'

/** A heading inside a card, over a list or a form: 16px, semibold. */
export const MK_INNER_TITLE =
  'text-base font-semibold normal-case tracking-normal text-ink'

/** A sentence or an answer: 16px ink. */
export const MK_BODY = 'text-base text-ink break-words'

/** A date, an id or another small fact: 14px charcoal. */
export const MK_META = 'font-subhead text-sm text-charcoal'

/** Something went wrong with money or a send: Danger words, never a fill (rule 9). */
export const MK_BAD =
  'font-subhead text-base font-semibold text-[#9E2A2A]'
