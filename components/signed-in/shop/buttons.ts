import { FOCUS_RING } from '@/components/account/refresh/look'
import { BTN_PRIMARY, BTN_SECONDARY, PAGE, TEXT_LINK } from '@/components/signed-in/member/look'

/** Ticket 430: the member buttons, plus the Danger outline (rule 9). */
export { BTN_PRIMARY, BTN_SECONDARY, PAGE, TEXT_LINK }

export const BTN_DANGER = `inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[#9E2A2A] bg-white px-5 font-subhead text-base font-semibold text-[#9E2A2A] transition-colors hover:bg-[#F7E4E4] ${FOCUS_RING}`
