'use client'

import { useActionState, useState } from 'react'
import { useFormStatus } from 'react-dom'
import { useRouter, useSearchParams } from 'next/navigation'
import { Loader2, ChevronRight, Store, Search } from 'lucide-react'

import { CityCombobox } from '@/components/onboarding/CityCombobox'
import { setOnboardingRoleAction } from '@/lib/actions/account/setOnboardingRole'
import type { PlaceSuggestion } from '@/lib/geo/placeQueries'
import type { OnboardingRole } from '@/lib/auth/onboardingRole'
import { ONBOARDING_INTERESTS, type Interest } from '@/lib/onboarding/interests'
import { safeNextOrNull } from '@/lib/services/auth/safeNext'
import { cn } from '@/lib/utils'

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-amber-gold text-brand-black font-body font-bold text-sm hover:bg-light-gold transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
    >
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
      {pending ? 'Saving…' : label}
      {!pending && <ChevronRight className="size-4" aria-hidden="true" />}
    </button>
  )
}

interface OnboardingFlowProps {
  /**
   * The role the user picked at sign-up, normalized by the page. Used only when
   * the URL carries no ?role= — auth-callback lands here with a bare path, so
   * this is the ordinary case, not the fallback.
   */
  savedRole?: OnboardingRole
  /**
   * Ticket 370: where the person was going when sign-up interrupted them, kept
   * on the account at sign-up (lib/services/auth/signupResume.ts). Used when
   * the URL carries no ?next=, which is the ordinary case after the confirm
   * email.
   */
  savedNext?: string | null
  /** Ticket 444: the interests offered. The first ten unless the page says more. */
  choices?: readonly Interest[]
  /** Ticket 445: the city they picked on Discover, filled in to keep, change or skip. */
  pickedPlace?: PlaceSuggestion | null
}

export function OnboardingFlow({
  savedRole,
  savedNext,
  choices = ONBOARDING_INTERESTS,
  pickedPlace = null,
}: OnboardingFlowProps) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const roleParam = searchParams.get('role') ?? savedRole ?? 'supporter'
  const next = searchParams.get('next') ?? savedNext ?? ''

  const isOwner = roleParam === 'owner'

  const [step, setStep] = useState(1)
  const [selectedPlace, setSelectedPlace] = useState<PlaceSuggestion | null>(pickedPlace)
  const [selectedCategories, setSelectedCategories] = useState<string[]>([])

  const fromDiscover = pickedPlace !== null && selectedPlace === pickedPlace

  const dbRole: 'supporter' | 'owner' = isOwner ? 'owner' : 'supporter'

  const [roleState, roleAction] = useActionState(setOnboardingRoleAction, null)

  function getPostOnboardingDestination() {
    // Ticket 305: only a path on this site (no `/\host`, `//host` or scheme).
    const safe = safeNextOrNull(next)
    if (safe) return safe
    if (isOwner) return '/claim'
    return '/account/saved'
  }

  // The owner buttons name a section. When the person was already headed
  // somewhere inside it (a claim with ?plan=, say), keep that page.
  function ownerDestination(section: '/claim' | '/add-business') {
    const safe = safeNextOrNull(next)
    const rest = safe?.startsWith(section) ? safe.slice(section.length) : null
    if (safe && rest !== null && (rest === '' || /^[/?#]/.test(rest))) return safe
    // Ticket 374: "Add my business" already says which kind, so skip the chooser.
    return section === '/add-business' ? '/add-business?as=business' : section
  }

  // Every exit builds its form data here, so the place is always saved.
  // `place` is a Census place GEOID from the US list (ticket 230).
  // Interests are added only by "Get started".
  function buildFormData(interests: string[] = []) {
    const formData = new FormData()
    formData.set('role', dbRole)
    if (selectedPlace) formData.set('place', selectedPlace.geoid)
    for (const slug of interests) formData.append('interests', slug)
    return formData
  }

  function handleCitySkip() {
    setSelectedPlace(null)
    setStep(2)
  }

  function handleCityNext() {
    setStep(2)
  }

  function toggleCategory(cat: string) {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    )
  }

  async function handleFinalSubmit(overrideDest?: string) {
    // Best-effort: a failed save never blocks the redirect.
    await setOnboardingRoleAction(null, buildFormData()).catch(() => null)

    // A Save interrupted by sign-up finishes on the listing itself: its `next`
    // carries ?pending_save= (lib/saves/pendingSave.ts).
    router.push(overrideDest ?? getPostOnboardingDestination())
  }

  return (
    <div className="min-h-screen bg-deep-bg flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg">
        {/* Header */}
        <div className="text-center mb-8">
          <p className="font-headline text-2xl text-gold">The BLACQList</p>
          <p className="font-subhead text-sm text-white/50 mt-1">Step {step} of 2</p>
          {/* Progress bar */}
          {/* The role sits on the track, not the fill, and runs 0..2 so the
              value matches the bar: step 1 is half full, step 2 is full. */}
          <div
            role="progressbar"
            aria-valuenow={step}
            aria-valuemin={0}
            aria-valuemax={2}
            aria-valuetext={`Step ${step} of 2`}
            aria-label="Onboarding progress"
            className="mt-3 h-1 bg-white/10 rounded-full overflow-hidden w-48 mx-auto"
          >
            <div
              aria-hidden="true"
              className="h-full bg-amber-gold rounded-full transition-all duration-300"
              style={{ width: step === 1 ? '50%' : '100%' }}
            />
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-xl p-8">
          {/* ── Step 1: City ─────────────────────────────────────── */}
          {step === 1 && (
            <>
              <h1 className="font-headline text-[22px] text-brand-black mb-1">
                Where Are You Based?
              </h1>
              <p className="font-subhead text-sm text-charcoal mb-6">
                We&apos;ll show you relevant businesses nearby. You can change this later.
              </p>

              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="city"
                    className="font-subhead text-sm font-semibold text-brand-black"
                  >
                    Your City
                  </label>
                  <CityCombobox
                    id="city"
                    value={selectedPlace}
                    onChange={setSelectedPlace}
                    className="h-11 w-full rounded-lg border border-charcoal/30 bg-white font-subhead text-sm text-brand-black px-3 pr-9 focus:outline-none focus:ring-2 focus:ring-brand-black/20 focus:border-brand-black"
                  />
                  {fromDiscover && (
                    <p className="font-subhead text-sm text-charcoal">
                      The city you picked on Discover. Change it if you live somewhere else.
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between mt-4">
                  <button
                    type="button"
                    onClick={handleCitySkip}
                    className="inline-flex min-h-11 items-center font-subhead text-sm text-charcoal-soft hover:text-charcoal underline underline-offset-2"
                  >
                    Skip for Now
                  </button>
                  <button
                    type="button"
                    onClick={handleCityNext}
                    className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-amber-gold text-brand-black font-body font-bold text-sm hover:bg-light-gold transition-colors"
                  >
                    Next
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </>
          )}

          {/* ── Step 2A: Owner ───────────────────────────────────── */}
          {step === 2 && isOwner && (
            <>
              <h1 className="font-headline text-[22px] text-brand-black mb-1">
                Ready to Get Listed?
              </h1>
              <p className="font-subhead text-sm text-charcoal mb-6">
                Search for an existing listing to claim it, or add your business from scratch.
              </p>

              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() => void handleFinalSubmit(ownerDestination('/claim'))}
                  className="flex items-center gap-4 rounded-xl border border-charcoal/20 p-4 hover:border-brand-black hover:bg-pale-lavender/40 transition-colors cursor-pointer text-left"
                >
                  <div className="flex-shrink-0 w-10 h-10 rounded-full bg-pale-lavender flex items-center justify-center">
                    <Search className="size-5 text-brand-black" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-subhead text-sm font-semibold text-brand-black">
                      Search for my listing
                    </p>
                    <p className="font-subhead text-xs text-charcoal-soft">
                      Claim your existing page on The BLACQList
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => void handleFinalSubmit(ownerDestination('/add-business'))}
                  className="flex items-center gap-4 rounded-xl border border-charcoal/20 p-4 hover:border-brand-black hover:bg-pale-lavender/40 transition-colors cursor-pointer text-left"
                >
                  <div className="flex-shrink-0 w-10 h-10 rounded-full bg-pale-lavender flex items-center justify-center">
                    <Store className="size-5 text-brand-black" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-subhead text-sm font-semibold text-brand-black">
                      Add my business
                    </p>
                    <p className="font-subhead text-xs text-charcoal-soft">
                      Create a new page on The BLACQList
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => void handleFinalSubmit()}
                  className="min-h-11 font-subhead text-sm text-charcoal-soft hover:text-charcoal underline underline-offset-2 text-center mt-2"
                >
                  I&apos;ll Do This Later
                </button>
              </div>

              {roleState && 'error' in roleState && (
                <p role="alert" className="text-xs font-subhead text-red-600 mt-3 text-center">
                  {roleState.error}
                </p>
              )}
            </>
          )}

          {/* ── Step 2B: Supporter ───────────────────────────────── */}
          {step === 2 && !isOwner && (
            <>
              <h1 className="font-headline text-[22px] text-brand-black mb-1">
                What Are You Looking For?
              </h1>
              <p className="font-subhead text-sm text-charcoal mb-4">
                Select what interests you. We&apos;ll personalize your experience.
              </p>

              <div className="flex flex-wrap gap-2 mb-6">
                {choices.map(({ slug, label }) => {
                  const active = selectedCategories.includes(slug)
                  return (
                    <button
                      key={slug}
                      type="button"
                      onClick={() => toggleCategory(slug)}
                      aria-pressed={active}
                      className={cn(
                        'min-h-11 px-4 py-1.5 rounded-full text-xs font-subhead font-semibold border transition-colors',
                        active
                          ? 'bg-brand-black text-white border-brand-black'
                          : 'bg-white text-charcoal border-charcoal/30 hover:border-charcoal/60'
                      )}
                    >
                      {label}
                    </button>
                  )
                })}
              </div>

              <form
                action={async () => {
                  await Promise.resolve(roleAction(buildFormData(selectedCategories))).catch(
                    () => null
                  )
                  router.push(getPostOnboardingDestination())
                }}
                className="flex items-center justify-between"
              >
                <button
                  type="button"
                  onClick={() => {
                    void setOnboardingRoleAction(null, buildFormData())
                      .catch(() => null)
                      .then(() => router.push(getPostOnboardingDestination()))
                  }}
                  className="inline-flex min-h-11 items-center font-subhead text-sm text-charcoal-soft hover:text-charcoal underline underline-offset-2"
                >
                  Skip
                </button>
                <SubmitButton label="Get Started" />
              </form>

              {roleState && 'error' in roleState && (
                <p role="alert" className="text-xs font-subhead text-red-600 mt-3 text-center">
                  {roleState.error}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
