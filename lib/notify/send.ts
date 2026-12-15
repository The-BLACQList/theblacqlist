import 'server-only'

import { isFeatureEnabled } from '@/lib/env'
import {
  ALERT_CAP,
  CAP_WINDOW_MS,
  CAPPED_KINDS,
  PREF_FOR_KIND,
  type NotifyPref,
  type SendKind,
} from '@/lib/notify/kinds'
import { unsubscribeReady } from '@/lib/notify/token'
import type { createServiceClient } from '@/lib/supabase/server'

// Ticket 361: the one gate every habit email passes. A sender calls
// claimSend() first and sends only on 'claimed'. The claim is the
// notification_sends row, written BEFORE the send, so a cron that runs twice
// can't send twice: the second insert hits UNIQUE (user_id, kind, ref).

type Service = ReturnType<typeof createServiceClient>

export type GateResult = 'ok' | 'flag_off' | 'no_link' | 'off' | 'capped' | 'error'
export type ClaimResult = Exclude<GateResult, 'ok'> | 'claimed' | 'already_sent'

const CAPPED = [...CAPPED_KINDS]

/**
 * May this member get this kind of email now? Checks, in order: the habits
 * flag, a working unsubscribe link, the member's switch, and for alerts the
 * 2-in-7-days cap. A failed read says no: a missed email beats an unwanted one.
 */
export async function canSend(service: Service, userId: string, kind: SendKind, now: Date = new Date()): Promise<GateResult> {
  if (!isFeatureEnabled('habits')) return 'flag_off'
  if (!unsubscribeReady()) return 'no_link'

  const pref = PREF_FOR_KIND[kind]
  const { data, error } = await service.from('notification_prefs').select(pref).eq('user_id', userId).maybeSingle()
  if (error) return 'error'
  if (!data || (data as Record<NotifyPref, boolean>)[pref] !== true) return 'off'

  if (CAPPED_KINDS.has(kind)) {
    const since = new Date(now.getTime() - CAP_WINDOW_MS).toISOString()
    const { count, error: countError } = await service
      .from('notification_sends')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .in('kind', CAPPED)
      .gte('sent_at', since)
    if (countError || count === null) return 'error'
    if (count >= ALERT_CAP) return 'capped'
  }
  return 'ok'
}

/** Logs the send. 'already_sent' when this (member, kind, ref) went out before. */
export async function recordSend(
  service: Service,
  userId: string,
  kind: SendKind,
  ref: string,
  now: Date = new Date()
): Promise<'claimed' | 'already_sent' | 'error'> {
  const { error } = await service
    .from('notification_sends')
    .insert({ user_id: userId, kind, ref, sent_at: now.toISOString() })
  if (!error) return 'claimed'
  return error.code === '23505' ? 'already_sent' : 'error'
}

/** canSend, then recordSend. Send the email only when this returns 'claimed'. */
export async function claimSend(
  service: Service,
  { userId, kind, ref, now = new Date() }: { userId: string; kind: SendKind; ref: string; now?: Date }
): Promise<ClaimResult> {
  const gate = await canSend(service, userId, kind, now)
  if (gate !== 'ok') return gate
  return recordSend(service, userId, kind, ref, now)
}

/**
 * Turns one switch off for a member, from an unsubscribe link. Works with the
 * habits flag off: leaving is always allowed. True when the row is off now.
 */
export async function turnOffPref(service: Service, userId: string, pref: NotifyPref): Promise<boolean> {
  const { error } = await service
    .from('notification_prefs')
    .upsert(
      {
        user_id: userId,
        ...({ [pref]: false } as Partial<Record<NotifyPref, boolean>>),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    )
  // 23503: the account is gone. Nothing is left to send to, so it is off.
  return !error || error.code === '23503'
}
