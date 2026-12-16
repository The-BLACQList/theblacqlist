'use server'

import { after } from 'next/server'

import { sendEmail } from '@/lib/email/resend'
import { WelcomeEmail } from '@/lib/email/templates/welcome'
import {
  SIGNUP_NEXT_KEY,
  WELCOME_PENDING_KEY,
  isWelcomePending,
} from '@/lib/services/auth/signupResume'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/server'
import { ONBOARDING_COMPLETED_KEY, hasCompletedOnboarding } from '@/lib/services/auth/onboarding'
import { INTERESTS_METADATA_KEY, parseInterests } from '@/lib/onboarding/interests'
import { PLACE_GEOID_PATTERN } from '@/lib/geo/usPlaces'
import type { Database } from '@/lib/supabase/database'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Saves the picked place and, when it is one of our active cities, the city
 * too. An unknown GEOID writes nothing.
 */
async function saveHomePlace(
  supabase: SupabaseClient<Database>,
  userId: string,
  geoid: string
): Promise<void> {
  const { data: place } = await supabase
    .from('us_places')
    .select('geoid, name, state_code')
    .eq('geoid', geoid)
    .maybeSingle()
  if (!place) return

  const update: { home_place_geoid: string; city_id?: string } = { home_place_geoid: place.geoid }
  const { data: city } = await supabase
    .from('cities')
    .select('id, states!cities_state_id_fkey!inner(code)')
    .eq('is_active', true)
    .ilike('name', place.name)
    .eq('states.code', place.state_code)
    .limit(1)
    .maybeSingle()
  if (city) update.city_id = city.id

  await supabase.from('profiles').update(update).eq('id', userId)
}

type OnboardingRole = 'supporter' | 'owner'

type SetOnboardingRoleState =
  | { error: string; code: string }
  | { success: true; role: OnboardingRole }
  | null

export async function setOnboardingRoleAction(
  _prev: SetOnboardingRoleState,
  formData: FormData
): Promise<SetOnboardingRoleState> {
  const roleRaw = formData.get('role')?.toString()

  if (roleRaw !== 'supporter' && roleRaw !== 'owner') {
    return {
      error: 'Invalid role selection.',
      code: 'VALIDATION_ERROR',
    }
  }

  const role: OnboardingRole = roleRaw

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'You must be signed in.', code: 'AUTH_REQUIRED' }
  }

  // Every exit from the onboarding flow — Get started, Skip, and the save-intent
  // shortcut — passes through this action, so this is where onboarding is
  // marked done. Sign-in reads the stamp to decide whether to route back here
  // (lib/services/auth/onboarding.ts). Best-effort: a failed stamp only means
  // the person sees onboarding once more on their next sign-in.
  //
  // The same call carries the interests the supporter picked. Skip and the owner
  // buttons send none, so nothing is written for them. Saving is best-effort and
  // never blocks the redirect.
  const metadata: Record<string, unknown> = {}
  if (!hasCompletedOnboarding(user)) {
    metadata[ONBOARDING_COMPLETED_KEY] = new Date().toISOString()
  }
  // Ticket 370: the welcome email waits until the email is confirmed and
  // onboarding is done, so it never competes with the confirm link, and its
  // button fits the role picked here. Sent once: the flag is cleared with the
  // same update. Accounts made before the change carry no flag.
  const sendWelcome = isWelcomePending(user) && Boolean(user.email)
  if (sendWelcome) metadata[WELCOME_PENDING_KEY] = false
  // The saved place has done its job once onboarding is finished.
  if (user.user_metadata?.[SIGNUP_NEXT_KEY]) metadata[SIGNUP_NEXT_KEY] = null
  const interests = parseInterests(formData.getAll('interests').map(String))
  if (interests && interests.length > 0) {
    metadata[INTERESTS_METADATA_KEY] = interests
  }
  try {
    if (Object.keys(metadata).length > 0) {
      await supabase.auth.updateUser({ data: metadata })
    }

    // Home place (ticket 230): the form sends a Census place GEOID picked from
    // the US list. It is saved to profiles.home_place_geoid. When the place is
    // one of our active cities, profiles.city_id is set too, as before.
    //
    // RLS allows people to update their own profile ("profiles: authenticated
    // update own"), so the session client is enough.
    const placeGeoid = formData.get('place')?.toString().trim()
    if (placeGeoid && PLACE_GEOID_PATTERN.test(placeGeoid)) {
      await saveHomePlace(supabase, user.id, placeGeoid)
    }

    // City: the older form sent a slug from our own city list. Kept so a tab
    // opened before this release still saves.
    const citySlug = formData.get('city')?.toString().trim()
    if (!placeGeoid && citySlug && /^[a-z0-9-]{1,100}$/.test(citySlug)) {
      const { data: city } = await supabase
        .from('cities')
        .select('id')
        .eq('slug', citySlug)
        .eq('is_active', true)
        .maybeSingle()
      if (city) {
        await supabase.from('profiles').update({ city_id: city.id }).eq('id', user.id)
      }
    }
  } catch {
    // Best-effort: onboarding still completes.
  }

  if (sendWelcome && user.email) {
    const to = user.email
    const displayName =
      typeof user.user_metadata?.display_name === 'string' && user.user_metadata.display_name
        ? user.user_metadata.display_name
        : 'friend'
    after(() =>
      sendEmail({
        to,
        subject: 'Welcome to The BLACQList',
        react: WelcomeEmail({ displayName, role }),
      })
    )
  }

  // Uses service client to bypass RLS per api-contract.md Section 2 spec.
  try {
    const serviceClient = createServiceClient()

    // Check for existing role to satisfy idempotency (ROLE_ALREADY_SET = 409 equivalent)
    const { data: existing } = await serviceClient
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .in('role', ['supporter', 'owner'])
      .maybeSingle()

    if (existing) {
      // Already set — return success without error (idempotent)
      return { success: true, role: existing.role as OnboardingRole }
    }

    const { error } = await serviceClient.from('user_roles').insert({
      user_id: user.id,
      role,
      listing_id: null,
      granted_by: null,
    })

    if (error) {
      // Table does not exist yet — graceful no-op until schema migration runs
      if (
        error.code === '42P01' ||
        error.message.includes('does not exist') ||
        error.message.includes('relation')
      ) {
        return { success: true, role }
      }
      return { error: 'Something went wrong. Please try again.', code: 'SERVER_ERROR' }
    }

    return { success: true, role }
  } catch {
    return { error: 'Something went wrong. Please try again.', code: 'SERVER_ERROR' }
  }
}
