/**
 * Ticket 430 (Signed-In Refresh): the Shop's forms and buttons in the new
 * look. The Shop's client forms keep one markup for both looks, so each class
 * here is look-new: and sits after today's class on the same element. Off the
 * flag, and on public pages, none of it applies.
 *
 * Rule 7: Near-Black Primary, no gold on light. Rule 27: one input look, the
 * kit's fieldClass. Rule 39: 44px targets, 48px inputs.
 */
const RING =
  'look-new:focus-visible:outline-solid look-new:focus-visible:outline-2 look-new:focus-visible:outline-offset-2 look-new:focus-visible:outline-ground'

const N_BTN = `look-new:min-h-11 look-new:h-auto look-new:justify-center look-new:rounded-full look-new:px-5 look-new:text-base look-new:font-semibold ${RING}`

export const N_PRIMARY = `${N_BTN} look-new:border-0 look-new:bg-ground look-new:text-white look-new:hover:bg-ink`
export const N_SECONDARY = `${N_BTN} look-new:border look-new:border-[#85838A] look-new:bg-white look-new:text-ink look-new:hover:border-ink look-new:hover:bg-white`
export const N_DANGER = `${N_BTN} look-new:border look-new:border-[#9E2A2A] look-new:bg-white look-new:text-[#9E2A2A] look-new:hover:bg-[#F7E4E4]`
export const N_LINK = `look-new:inline-flex look-new:min-h-11 look-new:items-center look-new:text-base look-new:font-semibold look-new:text-amber look-new:underline look-new:underline-offset-4 look-new:hover:text-ink ${RING}`

export const N_INPUT = `look-new:min-h-12 look-new:rounded-xl look-new:border-[#85838A] look-new:bg-white look-new:px-3.5 look-new:text-base look-new:text-ink look-new:focus:border-ink ${RING}`
export const N_LABEL = 'look-new:text-base look-new:font-semibold look-new:text-ink'
export const N_HINT = 'look-new:font-subhead look-new:text-sm look-new:text-charcoal'
export const N_BODY = 'look-new:text-base look-new:text-charcoal'
export const N_ERROR =
  'look-new:font-subhead look-new:text-sm look-new:font-normal look-new:text-[#9E2A2A]'

/** Kit Notice, on a message that keeps today's element. */
export const N_NOTE =
  'look-new:rounded-xl look-new:border look-new:border-[#E7E6EB] look-new:bg-[#ECEBEF] look-new:p-4 look-new:text-base look-new:text-ink'
export const N_PROBLEM =
  'look-new:rounded-xl look-new:border-2 look-new:border-[#9E2A2A] look-new:bg-white look-new:p-4 look-new:text-base look-new:text-ink'

export const N_CARD =
  'look-new:rounded-2xl look-new:border-[#E7E6EB] look-new:bg-white look-new:p-5 look-new:md:p-6'
export const N_H2 =
  'look-new:font-headline look-new:text-[20px] look-new:font-medium look-new:leading-[1.25] look-new:tracking-normal look-new:text-ink look-new:normal-case'

/** A radio or checkbox row whose whole label is the target. */
export const N_CHOICE = 'look-new:min-h-11 look-new:gap-3 look-new:text-base look-new:text-ink'
export const N_CHECK = 'look-new:size-5 look-new:shrink-0 look-new:accent-ink'
