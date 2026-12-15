import 'server-only'

import { isFeatureEnabled } from '@/lib/env'
import type { createClient } from '@/lib/supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

/**
 * Ticket 361: should the calm "Get the Weekly Edit" card show? Only with the
 * habits flag on, and only to a member who hasn't turned the Edit on. A failed
 * read hides it: the card is an offer, not a need.
 */
export async function showWeeklyEditOffer(supabase: Client, userId: string): Promise<boolean> {
  if (!isFeatureEnabled('habits')) return false
  const { data, error } = await supabase
    .from('notification_prefs')
    .select('weekly_edit')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) return false
  return data?.weekly_edit !== true
}
