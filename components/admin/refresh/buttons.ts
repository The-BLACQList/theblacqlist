import { FOCUS_RING } from '@/components/account/refresh/look'

/**
 * Ticket 428: the two decision buttons. Approve is the one Primary, near black
 * (the old green read at 3.2:1). Reject is the Danger outline, never a fill (N3).
 */
const BASE = `inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 font-subhead text-base font-semibold disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING}`

export const BTN_APPROVE = `${BASE} bg-[#08080A] text-white hover:bg-ink`
export const BTN_DANGER = `${BASE} border border-[#9E2A2A] bg-white text-[#9E2A2A] hover:bg-[#F4F4F7]`
export const BTN_SECONDARY = `${BASE} border border-[#85838A] bg-white text-ink hover:bg-[#F4F4F7]`
export const FIELD = `block w-full rounded-xl border border-[#85838A] bg-white px-4 py-2.5 font-body text-base text-ink ${FOCUS_RING}`
export const TEXT_LINK = `inline-flex min-h-11 items-center rounded-lg font-subhead text-base font-semibold text-amber underline underline-offset-4 hover:text-ink ${FOCUS_RING}`
/** A row's one action: a text link in the table, a full button on a phone card. */
export const ROW_ACTION = `inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg font-subhead text-base font-semibold text-amber underline underline-offset-4 hover:text-ink max-md:rounded-full max-md:border max-md:border-[#85838A] max-md:bg-white max-md:px-5 max-md:text-ink max-md:no-underline md:text-sm ${FOCUS_RING}`

/**
 * The same buttons for the parts both looks share: today's classes stay, and
 * these take over inside data-look="new".
 */
const NEW_BASE =
  'look-new:inline-flex look-new:h-auto look-new:min-h-11 look-new:min-w-11 look-new:items-center look-new:justify-center look-new:gap-2 look-new:rounded-full look-new:border look-new:px-5 look-new:py-0 look-new:text-base look-new:font-semibold look-new:focus-visible:outline-2 look-new:focus-visible:outline-offset-2 look-new:focus-visible:outline-ground look-new:focus-visible:ring-2 look-new:focus-visible:ring-white look-new:disabled:opacity-60'
export const NEW_APPROVE = `${NEW_BASE} look-new:border-[#08080A] look-new:bg-[#08080A] look-new:text-white look-new:hover:bg-ink look-new:hover:text-white`
export const NEW_DANGER = `${NEW_BASE} look-new:border-[#9E2A2A] look-new:bg-white look-new:text-[#9E2A2A] look-new:hover:bg-[#F4F4F7] look-new:hover:text-[#9E2A2A]`
export const NEW_SECONDARY = `${NEW_BASE} look-new:border-[#85838A] look-new:bg-white look-new:text-ink look-new:hover:bg-[#F4F4F7] look-new:hover:text-ink`
export const NEW_FIELD =
  'look-new:min-h-11 look-new:rounded-xl look-new:border-[#85838A] look-new:bg-white look-new:px-4 look-new:py-2.5 look-new:text-base look-new:text-ink look-new:focus:border-[#85838A] look-new:focus-visible:outline-2 look-new:focus-visible:outline-offset-2 look-new:focus-visible:outline-ground look-new:focus-visible:ring-2 look-new:focus-visible:ring-white'
export const NEW_LABEL =
  'look-new:text-base look-new:font-semibold look-new:normal-case look-new:tracking-normal look-new:text-ink'
/** An error beside a button: ink words in the page's own type (rule 9). */
export const NEW_ERROR = 'look-new:font-subhead look-new:text-base look-new:text-[#9E2A2A]'
/** What happened, or a fact to read first: the page's grey, no status hue (rule 9). */
export const NEW_BOX =
  'look-new:rounded-xl look-new:border look-new:border-[#E7E6EB] look-new:bg-[#F4F4F7] look-new:p-4'
/** A problem in a box: white with the Danger line. */
export const NEW_ALERT =
  'look-new:rounded-xl look-new:border look-new:border-[#9E2A2A] look-new:bg-white look-new:p-4'
export const NEW_WORDS = 'look-new:text-base look-new:text-ink'
/** A form that opened under its button: today's tinted box goes, the card is enough. */
export const NEW_OPEN_FORM =
  'look-new:rounded-none look-new:border-0 look-new:bg-white look-new:p-0'
