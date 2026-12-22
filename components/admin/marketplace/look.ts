import { FOCUS_RING } from '@/components/account/refresh/look'

/**
 * Ticket 432: the new look for the admin Shop pages (Product Review, Shop
 * Orders, Cases and Disputes, Stockists, Brand Directory). Every class here is
 * look-new:, added after today's classes, except the focus ring.
 */

/** A link on its own line or in a row of links (rules 7 and 16). */
const LINK = `look-new:inline-flex look-new:min-h-11 look-new:min-w-11 look-new:items-center look-new:font-subhead look-new:font-semibold look-new:text-amber look-new:underline-offset-4 look-new:hover:text-amber look-new:hover:underline ${FOCUS_RING}`
export const MK_LINK = `${LINK} look-new:text-base`
/** The same link inside a line of small facts. */
export const MK_LINK_SM = `${LINK} look-new:text-sm`

/** A row of links under a page header. */
export const MK_LINK_ROW =
  'look-new:mt-3 look-new:flex look-new:flex-wrap look-new:gap-x-6 look-new:gap-y-1 look-new:[&>a]:m-0'

/** A white card. */
export const MK_CARD = 'look-new:rounded-2xl look-new:border-[#E7E6EB]'

/** A box inside a card: the page's grey, no status hue (rule 9). */
export const MK_INSET =
  'look-new:rounded-xl look-new:bg-[#F4F4F7] look-new:p-4 look-new:text-base look-new:text-ink'

/** Page section heading, 28/24 (rule 3). */
export const MK_SECTION =
  'look-new:font-headline look-new:text-[24px] look-new:font-medium look-new:normal-case look-new:leading-[1.2] look-new:tracking-[0.02em] look-new:text-ink look-new:md:text-[28px]'

/** The heading of one card in a list, 20px. */
export const MK_CARD_TITLE =
  'look-new:font-headline look-new:text-[20px] look-new:font-medium look-new:normal-case look-new:leading-[1.25] look-new:tracking-normal look-new:text-ink look-new:[overflow-wrap:anywhere]'

/** A heading inside a card, over a list or a form: 16px, semibold. */
export const MK_INNER_TITLE =
  'look-new:text-base look-new:font-semibold look-new:normal-case look-new:tracking-normal look-new:text-ink'

/** A sentence or an answer: 16px ink. */
export const MK_BODY = 'look-new:text-base look-new:text-ink look-new:break-words'

/** A date, an id or another small fact: 14px charcoal. */
export const MK_META = 'look-new:font-subhead look-new:text-sm look-new:text-charcoal'

/** Something went wrong with money or a send: Danger words, never a fill (rule 9). */
export const MK_BAD =
  'look-new:font-subhead look-new:text-base look-new:font-semibold look-new:text-[#9E2A2A]'

/** The four tables on the Stockists and Brand Directory pages, as they are today. */
export const MK_TABLE = {
  headRow: 'border-b border-charcoal/10 bg-[#f5f5f7]',
  head: 'px-5 py-3 font-subhead text-xs font-semibold uppercase tracking-wide text-charcoal-soft',
  cell: 'px-5 py-3',
  row: '',
} as const

/** Today's empty line in a white card. */
export const MK_NONE = {
  plainBox: 'rounded-xl border border-charcoal/10 bg-white px-5 py-8 text-center',
  plainBody: 'font-body text-sm text-charcoal-soft',
} as const
