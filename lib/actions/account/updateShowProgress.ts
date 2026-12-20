'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'

export type UpdateShowProgressState = { success: true; on: boolean } | { error: string }

/**
 * Saves Progress and Stamps (ticket 413, G1), in Settings, Privacy. On shows
 * Your {Month} and the Been There stamps; off hides both everywhere (D3) and
 * keeps the rows, so turning it back on brings the record back. Stored the
 * other way round, as profiles.hide_progress, so every member starts on.
 * Writes through the member's own session ("profiles: authenticated update own").
 */
export async function updateShowProgressAction(on: unknown): Promise<UpdateShowProgressState> {
  if (typeof on !== 'boolean') return { error: 'Something went wrong. Please try again.' }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Please sign in again to change this.' }

  const { data, error } = await supabase
    .from('profiles')
    .update({ hide_progress: !on } as never)
    .eq('id', user.id)
    .select('id')

  if (error || !data || data.length === 0) {
    console.error(`[account] progress switch save failed for user ${user.id}`)
    return { error: "We couldn't save that. Please try again." }
  }

  revalidatePath('/account/settings')
  revalidatePath('/account')
  return { success: true, on }
}
