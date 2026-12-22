import { Suspense } from 'react'

import { normalizeOnboardingRole } from '@/lib/auth/onboardingRole'
import { discoverForYouOn } from '@/lib/discover/flag'
import { homePlaceToOffer } from '@/lib/discover/person'
import { interestChoices } from '@/lib/onboarding/interests'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { savedSignupNext } from '@/lib/services/auth/signupResume'
import { OnboardingFlow } from './_components/OnboardingFlow'

export default async function OnboardingPage() {
  // The role the user picked at sign-up. Reading it here is the whole reason
  // the owner branch is reachable: auth-callback lands on a bare /onboarding
  // with no query string (app/auth/callback/route.ts:42), so without this every
  // new signup falls through to the supporter default.
  const user = await getRequestUser()
  const savedRole = normalizeOnboardingRole(user?.user_metadata?.onboarding_role)

  const forYou = discoverForYouOn()
  // The city they picked on Discover this visit, to start from (ticket 445).
  const pickedPlace = forYou ? await homePlaceToOffer() : null

  return (
    <Suspense>
      <OnboardingFlow
        savedRole={savedRole}
        savedNext={savedSignupNext(user)}
        choices={interestChoices(forYou)}
        pickedPlace={pickedPlace}
      />
    </Suspense>
  )
}
