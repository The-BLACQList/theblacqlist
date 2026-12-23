/**
 * Ticket 426: the classes every admin list repeats (Admin C, Q4: 14px cells,
 * amber links at 44px).
 */
export const CELL = {
  /** The name of the row. */
  name: 'font-subhead text-sm font-semibold text-ink max-md:text-base',
  text: 'font-subhead text-sm text-charcoal',
  /** A second line under the name. */
  sub: 'mt-0.5 font-subhead text-sm font-normal text-charcoal',
  id: 'font-mono text-xs mt-0.5 font-normal text-charcoal',
  none: 'font-body text-sm text-charcoal',
  /** An id or other machine value beside the evidence. */
  machine: 'font-mono break-words text-xs text-charcoal',
  /** The link in the action column. */
  link: 'font-subhead font-semibold text-amber inline-flex min-h-11 min-w-11 items-center text-sm underline-offset-4 hover:text-amber hover:underline',
  /** A link to something that can take an account away (rule 9). */
  danger:
    'font-subhead font-semibold inline-flex min-h-11 items-center text-sm text-[#9E2A2A] underline-offset-4 hover:text-[#9E2A2A] hover:underline',
} as const

/** A tag's shape and colours without its line or type, for a chip with its own. */
export const TAG_SHAPE =
  'inline-flex rounded-full min-h-[26px] items-center border-transparent bg-[#ECEBEF] px-2.5 text-[13px] font-medium text-ink'

/** A fact beside the status: a tag, never a pill (rule 36, kit/Tag). */
export const TAG =
  'rounded-full border py-0.5 font-subhead inline-flex min-h-[26px] items-center border-transparent bg-[#ECEBEF] px-2.5 text-[13px] font-medium text-ink'

/** What somebody wrote, in the grey box an admin reads before deciding. */
export const EVIDENCE =
  'border font-body whitespace-pre-wrap break-words rounded-xl border-[#E7E6EB] bg-[#F4F4F7] p-4 text-base text-ink'

/** The page's one Primary, in ink (rules 7 and 11). */
export const ADMIN_PRIMARY =
  'h-auto min-h-11 rounded-full bg-ink px-5 font-subhead text-base font-semibold text-white hover:bg-[#08080A]'

/** A section heading: the 20px card title. */
export const SECTION =
  'font-headline text-[20px] font-medium normal-case leading-[1.25] tracking-normal text-ink'

/** The same card title in Brand Black. */
export const CARD_TITLE =
  'text-brand-black font-headline text-[20px] font-medium leading-[1.25] tracking-normal'

/** A white panel. */
export const PANEL = 'border bg-white rounded-2xl border-[#E7E6EB]'

/** One number on a panel. */
export const STAT = {
  label: 'font-subhead text-sm text-charcoal',
  value: 'font-headline mt-1 text-[30px] font-medium leading-[1.05] tabular-nums text-ink',
} as const

/** Body copy inside a panel, 12px today. */
export const NOTE = 'font-body text-base text-charcoal'

/** A card heading on the detail and form pages, 16px today. */
export const DETAIL_TITLE = 'font-headline text-[20px] font-medium leading-[1.25] text-ink'

/** A long id on a panel of its own. */
export const ID_LINE = 'font-mono break-all text-sm text-charcoal'

/** One plain sentence in a panel, 14px today. */
export const LINE = 'font-body text-base text-charcoal'

/** "No further action needed", the grey box under Admin Actions. */
export const QUIET_BOX = 'px-4 py-3 rounded-xl bg-[#F4F4F7]'
export const QUIET_TEXT = 'font-subhead text-base text-charcoal'

/** An outline button that goes somewhere (rule 11). */
export const ADMIN_SECONDARY =
  'h-auto min-h-11 rounded-full border-[#85838A] bg-white px-5 text-base text-ink hover:bg-[#F4F4F7]'
