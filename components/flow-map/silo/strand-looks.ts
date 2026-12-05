/**
 * Ticket 319: the strand looks a Preview can switch between. Kept apart from
 * strands.ts so the page and the HUD can name them without loading three.
 */

export type StrandLook = 'today' | 'current' | 'ribbon'

export const STRAND_LOOKS: readonly StrandLook[] = ['today', 'current', 'ribbon']

export const STRAND_LOOK_NAMES: Record<StrandLook, string> = {
  today: 'Today',
  current: 'B Current',
  ribbon: 'D Ribbon',
}

/** What a Preview opens on when the link names no look. */
export const PREVIEW_STRAND_LOOK: StrandLook = 'current'

export function parseStrandLook(v: string | null | undefined): StrandLook | null {
  return STRAND_LOOKS.find((l) => l === v) ?? null
}

/**
 * The look the page opens on. Production always draws today's strands and
 * shows no switch (null); anywhere else opens on `?strands=` or the default.
 */
export function pickStrandLook(param: string | undefined, production: boolean): StrandLook | null {
  if (production) return null
  return parseStrandLook(param) ?? PREVIEW_STRAND_LOOK
}
