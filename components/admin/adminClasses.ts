/**
 * Ticket 426: the classes every admin list repeats. The plain half is today's
 * look; the look-new: half is Admin C (Q4: 14px cells, amber links at 44px).
 */
export const CELL = {
  /** The name of the row. */
  name: 'font-subhead text-sm font-semibold text-brand-black look-new:text-ink look-new:max-md:text-base',
  text: 'font-body text-xs text-charcoal-soft look-new:font-subhead look-new:text-sm look-new:text-charcoal',
  /** A second line under the name. */
  sub: 'font-body text-xs text-charcoal-soft mt-0.5 look-new:font-subhead look-new:text-sm look-new:font-normal look-new:text-charcoal',
  id: 'font-mono text-xs text-charcoal-faint mt-0.5 look-new:font-normal look-new:text-charcoal',
  none: 'font-body text-xs text-charcoal-faint look-new:text-sm look-new:text-charcoal',
  /** An id or other machine value beside the evidence. */
  machine:
    'font-mono text-[11px] text-charcoal-faint look-new:break-words look-new:text-xs look-new:text-charcoal',
  /** The link in the action column. */
  link: 'font-subhead text-xs font-semibold text-amber hover:text-light-gold look-new:inline-flex look-new:min-h-11 look-new:min-w-11 look-new:items-center look-new:text-sm look-new:underline-offset-4 look-new:hover:text-amber look-new:hover:underline',
  /** A link to something that can take an account away (rule 9). */
  danger:
    'font-subhead text-xs font-semibold text-red-700 hover:text-red-900 look-new:inline-flex look-new:min-h-11 look-new:items-center look-new:text-sm look-new:text-[#9E2A2A] look-new:underline-offset-4 look-new:hover:text-[#9E2A2A] look-new:hover:underline',
} as const

/** The tag's new look on its own, for chips whose look today is not TAG's. */
export const TAG_NEW =
  'look-new:inline-flex look-new:rounded-full look-new:min-h-[26px] look-new:items-center look-new:border-transparent look-new:bg-[#ECEBEF] look-new:px-2.5 look-new:text-[13px] look-new:font-medium look-new:text-ink'

/** A fact beside the status: a tag, never a pill (rule 36, kit/Tag). */
export const TAG =
  'rounded-full border border-charcoal/15 px-2 py-0.5 font-subhead text-[11px] font-semibold text-charcoal look-new:inline-flex look-new:min-h-[26px] look-new:items-center look-new:border-transparent look-new:bg-[#ECEBEF] look-new:px-2.5 look-new:text-[13px] look-new:font-medium look-new:text-ink'

/** What somebody wrote, in the grey box an admin reads before deciding. */
export const EVIDENCE =
  'rounded-lg bg-[#f9f9fb] border border-charcoal/8 px-3 py-2 font-body text-sm text-charcoal whitespace-pre-wrap look-new:break-words look-new:rounded-xl look-new:border-[#E7E6EB] look-new:bg-[#F4F4F7] look-new:p-4 look-new:text-base look-new:text-ink'

/** Today's two solid chips beside a report. */
export const CHIP_ALERT =
  'rounded-full bg-red-50 px-2 py-0.5 font-subhead text-[11px] font-semibold text-red-700'
export const CHIP_NOTE =
  'rounded-full bg-charcoal/8 px-2 py-0.5 font-subhead text-[11px] font-semibold text-charcoal'

/** The page's one Primary: a gold pill today, ink in the new look (rules 7 and 11). */
export const ADMIN_PRIMARY =
  'look-new:h-auto look-new:min-h-11 look-new:rounded-full look-new:bg-ink look-new:px-5 look-new:font-subhead look-new:text-base look-new:font-semibold look-new:text-white look-new:hover:bg-[#08080A]'

/** The borderless status chip on Guides, Collections and BLACQlight today. */
export const CHIP = (on: boolean) =>
  `inline-flex items-center rounded-full px-2 py-0.5 text-xs font-subhead font-semibold ${
    on ? 'bg-green-50 text-green-700' : 'bg-charcoal/5 text-charcoal-soft'
  }`

/** A section heading: 12px caps today, the 20px card title in the new look. */
export const SECTION =
  'font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide look-new:font-headline look-new:text-[20px] look-new:font-medium look-new:normal-case look-new:leading-[1.25] look-new:tracking-normal look-new:text-ink'

/** The same card title where today's heading is a 14px or 16px label. */
export const CARD_TITLE =
  'font-subhead font-semibold text-brand-black look-new:font-headline look-new:text-[20px] look-new:font-medium look-new:leading-[1.25] look-new:tracking-normal'

/** A white panel. */
export const PANEL =
  'rounded-xl border border-charcoal/10 bg-white look-new:rounded-2xl look-new:border-[#E7E6EB]'

/** One number on a panel. */
export const STAT = {
  label:
    'font-body text-xs text-charcoal-soft look-new:font-subhead look-new:text-sm look-new:text-charcoal',
  value:
    'font-headline text-2xl text-brand-black mt-1 look-new:text-[30px] look-new:font-medium look-new:leading-[1.05] look-new:tabular-nums look-new:text-ink',
  sub: 'font-body text-[11px] text-charcoal-faint mt-0.5 look-new:font-subhead look-new:text-[13px] look-new:text-charcoal',
} as const

/** Body copy inside a panel, 12px today. */
export const NOTE = 'font-body text-xs text-charcoal-soft look-new:text-base look-new:text-charcoal'

/** A card heading on the detail and form pages, 16px today. */
export const DETAIL_TITLE =
  'font-headline text-base text-brand-black look-new:text-[20px] look-new:font-medium look-new:leading-[1.25] look-new:text-ink'

/** A long id on a panel of its own. */
export const ID_LINE =
  'font-mono text-xs text-charcoal-soft break-all look-new:text-sm look-new:text-charcoal'

/** One plain sentence in a panel, 14px today. */
export const LINE = 'font-body text-sm text-charcoal-soft look-new:text-base look-new:text-charcoal'

/** "No further action needed", the grey box under Admin Actions. */
export const QUIET_BOX =
  'rounded-lg bg-[#f5f5f7] px-4 py-3 look-new:rounded-xl look-new:bg-[#F4F4F7]'
export const QUIET_TEXT =
  'font-subhead text-sm text-charcoal-soft look-new:text-base look-new:text-charcoal'

/** An outline button that goes somewhere (rule 11). */
export const ADMIN_SECONDARY =
  'look-new:h-auto look-new:min-h-11 look-new:rounded-full look-new:border-[#85838A] look-new:bg-white look-new:px-5 look-new:text-base look-new:text-ink look-new:hover:bg-[#F4F4F7]'
