'use server'

import { discoverForYouOn } from '@/lib/discover/flag'
import { isFeatureEnabled } from '@/lib/env'
import { INTERESTS_METADATA_KEY, parseInterests } from '@/lib/onboarding/interests'
import { createClient } from '@/lib/supabase/server'

export type SetInterestsState = { success: true; interests: string[] } | { error: string }

/**
 * Ticket 387 (My Account round 2): Tune Your Picks. Saves the member's whole
 * interest list (the chips send every one that is on) to the same metadata key
 * onboarding writes, through their own session. Strict: one unknown slug
 * rejects the list. No revalidate: the chips stay put while the member taps,
 * and See Your New Picks refreshes the page once they are done. Behind
 * FEATURE_ACCOUNT_FOR_YOU, or Personalized Discover (444), whose Tune saves here too.
 */
export async function setInterestsAction(raw: unknown): Promise<SetInterestsState> {
  if (!isFeatureEnabled('accountForYou') && !discoverForYouOn()) return { error: 'This isn’t open yet.' }
  const interests = parseInterests(raw)
  if (!interests) return { error: 'Pick from the list.' }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Please sign in again to change this.' }

  const { error } = await supabase.auth.updateUser({ data: { [INTERESTS_METADATA_KEY]: interests } })
  if (error) return { error: 'We couldn’t save that. Please try again.' }
  return { success: true, interests }
}
