// Ticket 361: the habit email switches and send kinds. Pure, so the client
// form, the server actions and the tests share one list.
//
// A switch (pref) is what a member turns on. A send kind is what lands in
// notification_sends. Two kinds share the list_alerts switch.

export const NOTIFY_PREFS = [
  'weekly_edit',
  'owner_weekly',
  'list_alerts',
  'saturday_plan',
  'back_in_stock',
  'business_replied',
  'reorder',
] as const
export type NotifyPref = (typeof NOTIFY_PREFS)[number]

export const SEND_KINDS = [
  'weekly_edit',
  'owner_weekly',
  'new_match',
  'new_post',
  'back_in_stock',
  'business_replied',
  'reorder',
  'saturday_plan',
] as const
export type SendKind = (typeof SEND_KINDS)[number]

export const PREF_FOR_KIND: Record<SendKind, NotifyPref> = {
  weekly_edit: 'weekly_edit',
  owner_weekly: 'owner_weekly',
  new_match: 'list_alerts',
  new_post: 'list_alerts',
  back_in_stock: 'back_in_stock',
  business_replied: 'business_replied',
  reorder: 'reorder',
  saturday_plan: 'saturday_plan',
}

/**
 * The alerts the 2-a-week cap counts (habit plan D5, founder 2026-12-14). The
 * Weekly Edit and the owner note are their own weekly emails, and a reorder
 * reminder lands on the day the member picked, so none of those count. The
 * Friday reminder for a Saturday plan (414) does count.
 */
export const CAPPED_KINDS: ReadonlySet<SendKind> = new Set<SendKind>([
  'new_match',
  'new_post',
  'back_in_stock',
  'business_replied',
  'saturday_plan',
])
export const ALERT_CAP = 2
export const CAP_WINDOW_MS = 7 * 24 * 60 * 60 * 1000

export function isNotifyPref(value: unknown): value is NotifyPref {
  return typeof value === 'string' && (NOTIFY_PREFS as readonly string[]).includes(value)
}

export function isSendKind(value: unknown): value is SendKind {
  return typeof value === 'string' && (SEND_KINDS as readonly string[]).includes(value)
}

/** The switches as a member sees them. Owner-only switches say so. */
export const PREF_COPY: Record<NotifyPref, { label: string; hint: string; ownerOnly?: true; shopOnly?: true }> = {
  weekly_edit: {
    label: 'The Weekly Edit',
    hint: 'One email on Thursday morning with what is on near you and new from places you saved.',
  },
  owner_weekly: {
    label: 'Your Weekly Business Note',
    hint: 'Thursday morning: your views and saves for the week, and one thing to try.',
    ownerOnly: true,
  },
  // Ticket 378: the Shop's list matches ride this switch too, but before the
  // Shop opens its only email is a new post from a business the member saved.
  list_alerts: {
    label: 'New from Places You Saved',
    hint: 'When a business you saved posts something new.',
  },
  // Ticket 414: off until turned on, like every habit email.
  saturday_plan: {
    label: 'Your Saturday Plan',
    hint: 'One reminder Friday at 6 PM when you planned Saturday on My Account, then nothing.',
  },
  back_in_stock: {
    label: 'Back in Stock',
    hint: 'When an item on one of your saved lists can be bought again.',
    shopOnly: true,
  },
  business_replied: {
    label: 'A Business Replied',
    hint: 'When a business answers your message. At most one email a day for each chat.',
  },
  reorder: {
    label: 'Reorder Reminders',
    hint: 'On the day you picked for a saved list, a nudge to shop it again.',
    shopOnly: true,
  },
}

/** The name an unsubscribe page uses for a switch, in a sentence. */
export const PREF_NOUN: Record<NotifyPref, string> = {
  weekly_edit: 'the Weekly Edit',
  owner_weekly: 'your weekly business note',
  list_alerts: 'emails about new posts from places you saved',
  saturday_plan: 'Saturday plan reminders',
  back_in_stock: 'back-in-stock emails',
  business_replied: 'business reply emails',
  reorder: 'reorder reminders',
}
