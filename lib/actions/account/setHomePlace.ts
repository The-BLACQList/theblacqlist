'use server'

import { revalidatePath } from 'next/cache'

import { saveHomePlace } from '@/lib/account/homePlace'
import { isFeatureEnabled } from '@/lib/env'
import { PLACE_GEOID_PATTERN } from '@/lib/geo/usPlaces'
import { createClient } from '@/lib/supabase/server'

export type SetHomePlaceState =
  | { success: true; placeLabel: string; cityName: string | null }
  | { error: string }

/**
 * Ticket 380: the City card on My Account. Saves the picked US place and the
 * nearest active city (lib/account/homePlace.ts) through the member's own
 * session. Behind FEATURE_ACCOUNT_HOME.
 */
export async function setHomePlaceAction(geoid: unknown): Promise<SetHomePlaceState> {
  if (!isFeatureEnabled('accountHome')) return { error: 'This isn’t open yet.' }
  if (typeof geoid !== 'string' || !PLACE_GEOID_PATTERN.test(geoid)) {
    return { error: 'Pick your city from the list.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Please sign in again to change this.' }

  const result = await saveHomePlace(supabase, user.id, geoid)
  if (!result.ok) {
    return {
      error: result.reason === 'unknown_place' ? 'Pick your city from the list.' : 'We couldn’t save that. Please try again.',
    }
  }
  revalidatePath('/account')
  revalidatePath('/account/recommended')
  return { success: true, placeLabel: result.placeLabel, cityName: result.city?.name ?? null }
}
