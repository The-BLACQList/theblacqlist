'use server'

import { revalidatePath } from 'next/cache'

import { isFeatureEnabled } from '@/lib/env'
import { isNotifyPref } from '@/lib/notify/kinds'
import { cleanTimezone } from '@/lib/notify/timezone'
import { createClient } from '@/lib/supabase/server'

export type UpdateNotificationPrefState = { success: true; on: boolean } | { error: string }

/**
 * Saves one habit email switch (ticket 361) from the Notifications page, an
 * opt-in card or a saved list. Writes through the member's own session, so the
 * notification_prefs RLS keeps it to their own row. The browser's time zone
 * rides along on every save, so the Weekly Edit lands at 8am where they are.
 */
export async function updateNotificationPrefAction(
  pref: unknown,
  on: unknown,
  timezone?: unknown
): Promise<UpdateNotificationPrefState> {
  if (!isFeatureEnabled('habits')) return { error: 'This isn’t open yet.' }
  if (!isNotifyPref(pref) || typeof on !== 'boolean') return { error: 'Something went wrong. Please try again.' }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Please sign in again to change this.' }

  const tz = cleanTimezone(timezone)
  const { error } = await supabase
    .from('notification_prefs')
    .upsert(
      { user_id: user.id, [pref]: on, ...(tz ? { timezone: tz } : {}), updated_at: new Date().toISOString() },
      { onConflict: 'user_id' }
    )

  if (error) {
    console.error(`[notify] ${pref} switch save failed for user ${user.id} (${error.code})`)
    return { error: "We couldn't save that. Please try again." }
  }

  revalidatePath('/account/notifications')
  return { success: true, on }
}
