import 'server-only'

import type { HabitFooter } from '@/lib/email/templates/habit-alerts'
import { getAppUrl } from '@/lib/env'
import { PREF_COPY, type NotifyPref, type SendKind } from '@/lib/notify/kinds'
import { unsubscribePageUrl } from '@/lib/notify/token'

// Ticket 365: what every habit email carries at the bottom. The postal address
// is the one the launch emails use (SENDER_POSTAL_ADDRESS). Unset: no habit
// email is sent, the same as a missing unsubscribe secret.

export function postalAddress(): string | null {
  const value = process.env.SENDER_POSTAL_ADDRESS?.trim()
  return value ? value : null
}

export function habitFooter(userId: string, pref: NotifyPref): HabitFooter | null {
  const postal = postalAddress()
  if (!postal) return null
  return {
    switchLabel: PREF_COPY[pref].label,
    unsubscribeUrl: unsubscribePageUrl(userId, pref),
    manageUrl: `${getAppUrl()}/account/notifications`,
    postalAddress: postal,
  }
}

/**
 * A link in a habit email. It goes through /api/email/go, which counts the
 * open (ticket 369, B6) and lands on the page with its utm tags.
 */
export function habitLink(path: string, kind: SendKind): string {
  const sep = path.includes('?') ? '&' : '?'
  const to = `${path}${sep}utm_source=email&utm_medium=habit&utm_campaign=${kind}`
  return `${getAppUrl()}/api/email/go?to=${encodeURIComponent(to)}&k=${kind}`
}
