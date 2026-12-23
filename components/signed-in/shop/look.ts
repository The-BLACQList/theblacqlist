/**
 * Ticket 430 (Signed-In Refresh): the classes the Shop's forms and buttons share.
 *
 * Rule 7: Near-Black Primary, no gold on light. Rule 27: one input look, the
 * kit's fieldClass. Rule 39: 44px targets, 48px inputs.
 */
const RING =
  'focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ground'

const N_BTN = `min-h-11 h-auto justify-center rounded-full px-5 text-base font-semibold ${RING}`

export const N_PRIMARY = `${N_BTN} border-0 bg-ground text-white hover:bg-ink`
export const N_SECONDARY = `${N_BTN} border border-[#85838A] bg-white text-ink hover:border-ink hover:bg-white`
export const N_DANGER = `${N_BTN} border border-[#9E2A2A] bg-white text-[#9E2A2A] hover:bg-[#F7E4E4]`
export const N_LINK = `inline-flex min-h-11 items-center text-base font-semibold text-amber underline underline-offset-4 hover:text-ink ${RING}`

export const N_INPUT = `min-h-12 rounded-xl border-[#85838A] bg-white px-3.5 text-base text-ink focus:border-ink ${RING}`
export const N_LABEL = 'text-base font-semibold text-ink'
export const N_HINT = 'font-subhead text-sm text-charcoal'
export const N_BODY = 'text-base text-charcoal'
export const N_ERROR =
  'font-subhead text-sm font-normal text-[#9E2A2A]'

/** Kit Notice, for a message with its own element. */
export const N_NOTE =
  'rounded-xl border border-[#E7E6EB] bg-[#ECEBEF] p-4 text-base text-ink'
export const N_PROBLEM =
  'rounded-xl border-2 border-[#9E2A2A] bg-white p-4 text-base text-ink'

export const N_CARD =
  'rounded-2xl border-[#E7E6EB] bg-white p-5 md:p-6'
export const N_H2 =
  'font-headline text-[20px] font-medium leading-[1.25] tracking-normal text-ink normal-case'

/** A radio or checkbox row whose whole label is the target. */
export const N_CHOICE = 'min-h-11 gap-3 text-base text-ink'
export const N_CHECK = 'size-5 shrink-0 accent-ink'
