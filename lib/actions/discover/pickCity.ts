'use server'

import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'

import { loadActiveCities, saveHomeCityIfNone } from '@/lib/account/homePlace'
import { activeCityBySlug, DISCOVER_CITY_COOKIE } from '@/lib/discover/place'
import { discoverForYouOn } from '@/lib/discover/flag'
import { createClient } from '@/lib/supabase/server'

/** `home`: what happened to the home city. Null when it wasn't touched. */
export type PickCityState = { success: true; home: 'saved' | 'failed' | null } | { error: string }

const FAILED = { error: 'We couldn’t save that. Please try again.' }

/**
 * Ticket 441: the city Discover opens on, for this visit. One session cookie
 * with the slug, for members and visitors alike.
 *
 * A city picked from the list also becomes the home city of a member who has
 * none; the sheet says so first. One found by Use My Location never does:
 * where someone is standing isn't where they live.
 */
export async function pickDiscoverCityAction(slug: unknown, how: unknown): Promise<PickCityState> {
  if (!discoverForYouOn()) return { error: 'This isn’t open yet.' }
  if (how !== 'list' && how !== 'location') return FAILED

  const supabase = await createClient()
  const cities = await loadActiveCities(supabase)
  if (!cities) return FAILED
  const city = activeCityBySlug(slug, cities)
  if (!city) return { error: 'Pick your city from the list.' }

  // No maxAge: it ends with the browser session.
  ;(await cookies()).set(DISCOVER_CITY_COOKIE, city.slug, {
    path: '/',
    sameSite: 'lax',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
  })
  if (how === 'location') return { success: true, home: null }

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { success: true, home: null }
  const saved = await saveHomeCityIfNone(supabase, user.id, city)
  if (saved === 'saved') {
    revalidatePath('/account')
    revalidatePath('/account/recommended')
  }
  return { success: true, home: saved === 'has_home' ? null : saved }
}
