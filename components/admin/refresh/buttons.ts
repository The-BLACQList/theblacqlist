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
 * The same buttons, fields and boxes for the older admin forms, which set their
 * own type and spacing around them.
 */
const KIT_BASE =
  'inline-flex h-auto min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border px-5 py-0 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ground focus-visible:ring-2 focus-visible:ring-white disabled:opacity-60'
export const KIT_APPROVE = `${KIT_BASE} border-[#08080A] bg-[#08080A] text-white hover:bg-ink hover:text-white`
export const KIT_DANGER = `${KIT_BASE} border-[#9E2A2A] bg-white text-[#9E2A2A] hover:bg-[#F4F4F7] hover:text-[#9E2A2A]`
export const KIT_SECONDARY = `${KIT_BASE} border-[#85838A] bg-white text-ink hover:bg-[#F4F4F7] hover:text-ink`
export const KIT_FIELD =
  'min-h-11 rounded-xl border-[#85838A] bg-white px-4 py-2.5 text-base text-ink focus:border-[#85838A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ground focus-visible:ring-2 focus-visible:ring-white'
export const KIT_LABEL = 'text-base font-semibold normal-case tracking-normal text-ink'
/** An error beside a button: ink words in the page's own type (rule 9). */
export const KIT_ERROR = 'font-subhead text-base text-[#9E2A2A]'
/** What happened, or a fact to read first: the page's grey, no status hue (rule 9). */
export const KIT_BOX = 'rounded-xl border border-[#E7E6EB] bg-[#F4F4F7] p-4'
/** A problem in a box: white with the Danger line. */
export const KIT_ALERT = 'rounded-xl border border-[#9E2A2A] bg-white p-4'
export const KIT_WORDS = 'text-base text-ink'
/** A form that opened under its button: no box of its own, the card is enough. */
export const KIT_OPEN_FORM = 'rounded-none border-0 bg-white p-0'
