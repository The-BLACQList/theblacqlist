import 'server-only'

import { createHmac, timingSafeEqual } from 'node:crypto'

import { getAppUrl } from '@/lib/env'
import { isNotifyPref, type NotifyPref } from '@/lib/notify/kinds'

// Ticket 361: one-click unsubscribe links. The link names the member and the
// switch and carries an HMAC of both under EMAIL_PREFS_SECRET, so it works with
// no sign-in and can't be pointed at anyone else's switch. Same pattern as the
// file-scan callback (lib/marketplace/fileScan.ts). Rotating the secret breaks
// links already sent; the Notifications page still works.

const TOKEN_LENGTH = 32
const MIN_SECRET_LENGTH = 32
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function secret(): string | null {
  const value = process.env.EMAIL_PREFS_SECRET?.trim()
  return value && value.length >= MIN_SECRET_LENGTH ? value : null
}

/** True when habit emails can carry a working unsubscribe link. No secret, no send. */
export function unsubscribeReady(): boolean {
  return secret() !== null
}

export function unsubscribeToken(userId: string, pref: NotifyPref): string {
  const key = secret()
  if (!key) return ''
  return createHmac('sha256', key)
    .update(`bq-email-prefs:v1:${userId.toLowerCase()}:${pref}`)
    .digest('base64url')
    .slice(0, TOKEN_LENGTH)
}

export function unsubscribeTokenValid(
  userId: string | null | undefined,
  pref: string | null | undefined,
  token: string | null | undefined
): boolean {
  if (!userId || !UUID.test(userId) || !isNotifyPref(pref)) return false
  // base64url only: a multibyte token would make timingSafeEqual throw.
  if (!token || token.length !== TOKEN_LENGTH || !/^[A-Za-z0-9_-]+$/.test(token)) return false
  const want = unsubscribeToken(userId, pref)
  if (!want) return false
  return timingSafeEqual(Buffer.from(token), Buffer.from(want))
}

function query(userId: string, pref: NotifyPref): string {
  return `u=${encodeURIComponent(userId)}&k=${pref}&t=${unsubscribeToken(userId, pref)}`
}

/** The page link in the email footer: a confirm button, nothing changes on open. */
export function unsubscribePageUrl(userId: string, pref: NotifyPref): string {
  return `${getAppUrl()}/email/unsubscribe?${query(userId, pref)}`
}

/**
 * RFC 8058 one-click headers. Mail apps POST to the URL with the body
 * "List-Unsubscribe=One-Click"; the route turns the switch off.
 */
export function listUnsubscribeHeaders(userId: string, pref: NotifyPref): Record<string, string> {
  return {
    'List-Unsubscribe': `<${getAppUrl()}/api/email/unsubscribe?${query(userId, pref)}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  }
}
