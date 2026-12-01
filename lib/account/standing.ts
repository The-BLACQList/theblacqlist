import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/server'
import type { Database } from '@/lib/supabase/types'
import { ACCOUNT_CANT_POST_ERROR, standingInForce, type StandingRow, type StandingStatus } from './standingRules'

// Account standing (ticket 303). The server side: read an account's standing
// and the "can this account post?" check every write path runs.
// account_standing is service role only, so reads go through the service client.

type Service = SupabaseClient<Database>

export const STANDING_CHECK_FAILED_ERROR = 'Something went wrong. Please try again.'

export interface AccountStanding extends StandingRow {
  user_id: string
  set_by: string | null
  lifted_by: string | null
  queue_item_id: string | null
}

/** The account's standing row (in force or lifted), or null if it never had one. Throws if it can't tell. */
export async function getAccountStanding(service: Service, userId: string): Promise<AccountStanding | null> {
  const { data, error } = await service
    .from('account_standing')
    .select(
      'user_id, status, reason_code, note, set_by, set_at, appeal_until, appeal_received_at, lifted_at, lifted_by, queue_item_id'
    )
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw new Error('account_standing read failed')
  return data
}

/** 'restricted' | 'banned' while in force, else null. Throws if it can't tell. */
export async function standingFor(service: Service, userId: string): Promise<StandingStatus | null> {
  return standingInForce(await getAccountStanding(service, userId))
}

/**
 * Run right after the sign-in check in every write path (reviews, replies,
 * messages, posts, photos, pages, jobs, claims). Returns the error to show, or
 * null when the account may post. Fails closed: if the standing can't be read,
 * the write doesn't happen. RLS and the listings guard back this up in the
 * database (20261211000000_account_standing.sql).
 */
export async function assertCanPost(userId: string, service: Service = createServiceClient()): Promise<string | null> {
  try {
    return (await standingFor(service, userId)) ? ACCOUNT_CANT_POST_ERROR : null
  } catch {
    return STANDING_CHECK_FAILED_ERROR
  }
}
