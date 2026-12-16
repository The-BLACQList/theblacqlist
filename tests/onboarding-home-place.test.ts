// Ticket 230: onboarding saves the US place someone picked.
// Ticket 380: and the nearest active city within 60 miles (exact name first).

import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  place: null as null | { geoid: string; label: string; name: string; state_code: string; lat: number; lng: number },
  profileUpdate: vi.fn(),
  cityFilters: [] as Array<[string, string, unknown]>,
}))

vi.mock('@/lib/supabase/server', () => {
  const user = { id: 'u1', user_metadata: {} }
  const client = {
    auth: {
      getUser: async () => ({ data: { user } }),
      updateUser: async () => ({}),
    },
    from: (table: string) => {
      if (table === 'us_places') {
        const chain = {
          select: () => chain,
          eq: () => chain,
          maybeSingle: async () => ({ data: h.place }),
        }
        return chain
      }
      if (table === 'cities') {
        const chain = {
          select: () => chain,
          eq: (k: string, v: unknown) => (h.cityFilters.push(['eq', k, v]), chain),
          then: (resolve: (r: unknown) => unknown) => resolve({ data: CITIES, error: null }),
        }
        return chain
      }
      return {
        update: (v: unknown) => {
          h.profileUpdate(v)
          return { eq: async () => ({}) }
        },
      }
    },
  }
  const service = {
    from: () => ({
      select: () => ({
        eq: () => ({ in: () => ({ maybeSingle: async () => ({ data: { role: 'supporter' } }) }) }),
      }),
    }),
  }
  return { createClient: async () => client, createServiceClient: () => service }
})

// One active city: Atlanta, GA.
const CITIES = [
  { id: 'city-uuid', name: 'Atlanta', slug: 'atlanta', latitude: 33.749, longitude: -84.388, states: { code: 'GA' } },
]

const { setOnboardingRoleAction } = await import('@/lib/actions/account/setOnboardingRole')

function form(entries: [string, string][]) {
  const f = new FormData()
  for (const [k, v] of entries) f.append(k, v)
  return f
}

beforeEach(() => {
  h.place = null
  h.profileUpdate.mockClear()
  h.cityFilters = []
})

describe('setOnboardingRoleAction home place', () => {
  it('saves the place, and the city when it is one of ours', async () => {
    h.place = { geoid: '1304000', label: 'Atlanta, GA', name: 'Atlanta', state_code: 'GA', lat: 33.76, lng: -84.42 }
    const r = await setOnboardingRoleAction(
      null,
      form([
        ['role', 'supporter'],
        ['place', '1304000'],
      ])
    )
    expect(h.profileUpdate).toHaveBeenCalledWith({
      home_place_geoid: '1304000',
      city_id: 'city-uuid',
    })
    expect(h.cityFilters).toContainEqual(['eq', 'is_active', true])
    expect(r).toEqual({ success: true, role: 'supporter' })
  })

  it('maps a nearby town to the nearest city within 60 miles', async () => {
    h.place = { geoid: '1322052', label: 'Decatur, GA', name: 'Decatur', state_code: 'GA', lat: 33.77, lng: -84.3 }
    await setOnboardingRoleAction(
      null,
      form([
        ['role', 'supporter'],
        ['place', '1322052'],
      ])
    )
    expect(h.profileUpdate).toHaveBeenCalledWith({ home_place_geoid: '1322052', city_id: 'city-uuid' })
  })

  it('saves only the place for a town over 60 miles from our cities', async () => {
    h.place = { geoid: '2849320', label: 'Mound Bayou, MS', name: 'Mound Bayou', state_code: 'MS', lat: 33.88, lng: -90.73 }
    await setOnboardingRoleAction(
      null,
      form([
        ['role', 'owner'],
        ['place', '2849320'],
      ])
    )
    expect(h.profileUpdate).toHaveBeenCalledWith({ home_place_geoid: '2849320', city_id: null })
  })

  it('writes nothing for an unknown or malformed place', async () => {
    await setOnboardingRoleAction(
      null,
      form([
        ['role', 'supporter'],
        ['place', '9999999'],
      ])
    )
    await setOnboardingRoleAction(
      null,
      form([
        ['role', 'supporter'],
        ['place', "1'; drop"],
      ])
    )
    expect(h.profileUpdate).not.toHaveBeenCalled()
  })

  it('still completes onboarding when nothing is picked', async () => {
    const r = await setOnboardingRoleAction(null, form([['role', 'supporter']]))
    expect(h.profileUpdate).not.toHaveBeenCalled()
    expect(r).toEqual({ success: true, role: 'supporter' })
  })
})
