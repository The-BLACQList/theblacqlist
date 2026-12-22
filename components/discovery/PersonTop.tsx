import type { ReactNode } from 'react'
import { unstable_rethrow } from 'next/navigation'

import { DiscoverPlaceLine } from '@/components/discovery/place/DiscoverPlaceLine'
import { PlaceBar } from '@/components/discovery/place/PlaceBar'
import { DiscoverTune, InterestsPart, TuneBox } from '@/components/discovery/tune/DiscoverTune'
import { TuneFrame } from '@/components/discovery/tune/TuneFrame'
import { TUNE_UNTIL } from '@/lib/account/picks'
import { discoverPerson, guessPerson } from '@/lib/discover/person'
import { ALL_INTERESTS, readSavedInterests } from '@/lib/onboarding/interests'

/**
 * The Quick Bar, the place line and a member's Tune chips (ticket 444). One
 * piece, because the chips stand in for the bar's category row until a member
 * has enough interests. `browsing` is off once something is searched or filtered.
 * `bar` is asked whether its category row will show, for its own loader.
 */
export async function PersonTop({ bar, browsing }: { bar: (categories: boolean) => ReactNode; browsing: boolean }) {
  let person: Awaited<ReturnType<typeof discoverPerson>>
  try {
    person = await discoverPerson()
  } catch (error) {
    unstable_rethrow(error)
    // Nobody's page depends on knowing who they are.
    return bar(true)
  }
  if (!person.userId) {
    return (
      <>
        {bar(true)}
        <DiscoverPlaceLine jump={browsing} />
      </>
    )
  }
  const interests = readSavedInterests(person.interests, ALL_INTERESTS.length).map((i) => i.slug)
  return (
    <DiscoverTune initial={interests} browsing={browsing}>
      {bar(!(browsing && interests.length < TUNE_UNTIL))}
      <DiscoverPlaceLine jump={browsing}>
        <InterestsPart />
      </DiscoverPlaceLine>
      <TuneBox />
    </DiscoverTune>
  )
}

/** The same space while we find out who's looking. `bar` draws the bar's own loader. */
export async function PersonTopLoading({
  bar,
  browsing,
}: {
  bar: (categories: boolean) => ReactNode
  browsing: boolean
}) {
  const { interests } = await guessPerson()
  const tuning = browsing && interests !== null && interests.length < TUNE_UNTIL
  return (
    <>
      {bar(!tuning)}
      <PlaceBar tall={!tuning && !!interests?.length} />
      {tuning && <TuneFrame count={interests.length} />}
    </>
  )
}
