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
export const ROW_ACTION = `inline-flex min-h-11 items-center justify-center rounded-lg font-subhead text-base font-semibold text-amber underline underline-offset-4 hover:text-ink max-md:rounded-full max-md:border max-md:border-[#85838A] max-md:bg-white max-md:px-5 max-md:text-ink max-md:no-underline md:text-sm ${FOCUS_RING}`
