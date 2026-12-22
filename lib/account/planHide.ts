// Ticket 414: Hide This Card on My Account. The cookie holds the date the
// card showed (YYYY-MM-DD); the card stays off through that date and comes
// back after it. Per browser, like round 3's off switches.

export const PLAN_HIDE_COOKIE = 'bl_plan_hide'

const DATE = /^\d{4}-\d{2}-\d{2}$/

/** The date the card is hidden through, or null. */
export function readPlanHide(value: string | undefined | null): string | null {
  return value && DATE.test(value) ? value : null
}
