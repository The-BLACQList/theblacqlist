import { redirect } from 'next/navigation'

import { createClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { buildEntityUrl } from '@/lib/listings/url'
import { untyped } from '@/lib/actions/saved-lists/shared'
import { INTERESTS_METADATA_KEY, readSavedInterests } from '@/lib/onboarding/interests'

import { type RailList } from './ListRail'
import { showWeeklyEditOffer } from '@/lib/notify/offer'
import { SavedErrorView, SavedView } from '@/components/signed-in/member/SavedView'

interface SavedPageProps {
  searchParams: Promise<{ list?: string }>
}

export default async function SavedListingsPage({ searchParams }: SavedPageProps) {
  const [supabase, user] = await Promise.all([createClient(), getRequestUser()])

  if (!user) redirect('/sign-in?next=/account/saved')

  const { list: requestedListId } = await searchParams

  const { data: saves, error: savesError } = await supabase
    .from('saves')
    .select(
      `
      id,
      listing_id,
      created_at,
      listings!inner(
        id, name, slug, tagline, entity_type, trust_tier, status,
        cities!listings_city_id_fkey(name, slug, states!cities_state_id_fkey(code)),
        listing_details_business(phone, website_url)
      )
    `
    )
    .eq('user_id', user.id)
    .is('listings.deleted_at', null)
    .eq('listings.status', 'published')
    .order('created_at', { ascending: false })

  if (savesError) {
    // Ticket 419: the new List template.
    return <SavedErrorView />
  }

  const listings = (saves ?? []).map((s) => {
    const l = s.listings as unknown as {
      id: string
      name: string
      slug: string
      tagline: string | null
      entity_type: string
      trust_tier: string
      cities: { name: string; slug: string; states: { code: string } | null } | null
      listing_details_business: { phone: string | null; website_url: string | null } | null
    }
    return {
      saveId: s.id,
      listingId: s.listing_id,
      name: l.name,
      slug: l.slug,
      tagline: l.tagline,
      entity_type: l.entity_type,
      trust_tier: l.trust_tier,
      city: l.cities ? `${l.cities.name}, ${l.cities.states?.code ?? ''}` : null,
      citySlug: l.cities?.slug ?? null,
      website_url: l.listing_details_business?.website_url ?? null,
    }
  })

  // `saved_lists` / `saved_list_items` post-date `lib/supabase/types.ts`, so the
  // generated `Database` type does not know them — same escape hatch as
  // `lib/listings/entityPage.ts:132`. RLS still scopes both reads to this user.
  const sb = untyped(supabase)

  const { data: listRows } = await sb
    .from('saved_lists')
    .select('id, name')
    .eq('user_id', user.id)
    .order('name')

  const rawLists = (listRows ?? []) as { id: string; name: string }[]

  const { data: itemRows } =
    rawLists.length > 0
      ? await sb
          .from('saved_list_items')
          .select('list_id, save_id')
          .in(
            'list_id',
            rawLists.map((l) => l.id)
          )
      : { data: [] }

  const items = (itemRows ?? []) as { list_id: string; save_id: string }[]

  // Only memberships whose save is actually visible here count — a listing that
  // was unpublished after being filed should not inflate a list's badge.
  const visibleSaveIds = new Set(listings.map((l) => l.saveId))
  const listsBySave = new Map<string, string[]>()
  const countByList = new Map<string, number>()

  for (const item of items) {
    if (!visibleSaveIds.has(item.save_id)) continue
    listsBySave.set(item.save_id, [...(listsBySave.get(item.save_id) ?? []), item.list_id])
    countByList.set(item.list_id, (countByList.get(item.list_id) ?? 0) + 1)
  }

  const nameByList = new Map(rawLists.map((l) => [l.id, l.name]))
  const lists: RailList[] = rawLists.map((l) => ({
    id: l.id,
    name: l.name,
    count: countByList.get(l.id) ?? 0,
  }))

  // An unknown or just-deleted `?list=` falls back to All saved rather than
  // rendering an empty view for a list that no longer exists.
  const activeListId = requestedListId && nameByList.has(requestedListId) ? requestedListId : null

  const visible = activeListId
    ? listings.filter((l) => (listsBySave.get(l.saveId) ?? []).includes(activeListId))
    : listings

  // Empty list: offer the categories the supporter picked in onboarding.
  const interests = readSavedInterests(user.user_metadata?.[INTERESTS_METADATA_KEY])

  const pickerLists = rawLists.map((l) => ({ id: l.id, name: l.name }))
  // Ticket 361: the calm Weekly Edit offer, on the empty page only.
  const offerEdit = listings.length === 0 && (await showWeeklyEditOffer(supabase, user.id))

  // Ticket 419: the new List template.
  return (
    <SavedView
      places={visible.map((l) => ({
        saveId: l.saveId,
        listingId: l.listingId,
        name: l.name,
        href: buildEntityUrl(l.entity_type, l.citySlug, l.slug),
        tagline: l.tagline,
        city: l.city,
        websiteUrl: l.website_url,
        memberOf: listsBySave.get(l.saveId) ?? [],
      }))}
      total={listings.length}
      lists={lists}
      activeList={lists.find((l) => l.id === activeListId) ?? null}
      pickerLists={pickerLists}
      interests={interests}
      offerEdit={offerEdit}
    />
  )
}
