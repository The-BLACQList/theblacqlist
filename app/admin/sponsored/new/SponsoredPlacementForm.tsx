'use client'

import { useActionState, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createSponsoredPlacement } from '@/lib/actions/admin/createSponsoredPlacement'
import type { CreateSponsoredPlacementState } from '@/lib/actions/admin/createSponsoredPlacement'
import {
  NEW_ALERT,
  NEW_APPROVE,
  NEW_FIELD,
  NEW_LABEL,
  NEW_SECONDARY,
  NEW_WORDS,
} from '@/components/admin/refresh/buttons'
import {
  FormHint,
  NEW_HINT,
  NEW_NO_EXAMPLE,
  NEW_TICK,
  OptionalMark,
} from '@/components/admin/refresh/form'

interface Props {
  cities: { id: string; name: string }[]
  categories: { id: string; name: string }[]
}

const initial: CreateSponsoredPlacementState = {}

export function SponsoredPlacementForm({ cities, categories }: Props) {
  const router = useRouter()
  const [state, action, pending] = useActionState(createSponsoredPlacement, initial)

  const [listingSearch, setListingSearch] = useState('')
  const [listingResults, setListingResults] = useState<
    { id: string; name: string; slug: string }[]
  >([])
  const [selectedListing, setSelectedListing] = useState<{ id: string; name: string } | null>(null)
  const [searching, setSearching] = useState(false)

  if (state.success) {
    router.push('/admin/sponsored')
  }

  async function handleListingSearch(q: string) {
    setListingSearch(q)
    setSelectedListing(null)
    if (q.trim().length < 2) {
      setListingResults([])
      return
    }
    setSearching(true)
    try {
      const res = await fetch(`/api/admin/listings-search?q=${encodeURIComponent(q)}`)
      const json = await res.json()
      setListingResults(json.listings ?? [])
    } catch {
      setListingResults([])
    } finally {
      setSearching(false)
    }
  }

  return (
    <form action={action} className="space-y-5">
      {/* Listing search */}
      <div>
        <label
          htmlFor="listing_search"
          className={`block font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide mb-1.5 ${NEW_LABEL}`}
        >
          Listing{' '}
          <span aria-hidden="true" className="look-new:hidden">
            *
          </span>
        </label>
        <FormHint id="listing_search-hint" next="Search by name, then choose one." />
        {selectedListing ? (
          <div
            className={`flex items-center justify-between rounded-lg border border-charcoal/20 bg-pale-lavender/30 px-4 py-2.5 look-new:gap-3 look-new:rounded-xl look-new:border-[#E7E6EB] look-new:bg-[#F4F4F7] look-new:py-1`}
          >
            <span className={`font-body text-sm text-brand-black ${NEW_WORDS}`}>
              {selectedListing.name}
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedListing(null)
                setListingSearch('')
              }}
              className={`font-body text-xs text-charcoal-soft hover:text-charcoal underline look-new:inline-flex look-new:min-h-11 look-new:min-w-11 look-new:items-center look-new:font-subhead look-new:text-base look-new:font-semibold look-new:text-amber look-new:underline-offset-4 look-new:hover:text-ink`}
            >
              Change<span className="sr-only hidden look-new:inline"> Listing</span>
            </button>
          </div>
        ) : (
          <div className="relative">
            <input
              id="listing_search"
              aria-describedby="listing_search-hint"
              type="text"
              value={listingSearch}
              onChange={(e) => handleListingSearch(e.target.value)}
              aria-label="Listing, Search by Name"
              placeholder="Search listings by name…"
              className={`w-full rounded-lg border border-charcoal/20 px-4 py-2.5 font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/40 ${NEW_FIELD} ${NEW_NO_EXAMPLE}`}
            />
            {listingResults.length > 0 && (
              <ul className="absolute z-10 mt-1 w-full rounded-lg border border-charcoal/10 bg-white shadow-lg overflow-hidden">
                {listingResults.map((l) => (
                  <li key={l.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedListing(l)
                        setListingResults([])
                      }}
                      className={`w-full text-left px-4 py-2.5 font-body text-sm text-brand-black hover:bg-pale-lavender/40 transition-colors look-new:min-h-11 look-new:text-base look-new:hover:bg-[#F4F4F7]`}
                    >
                      {l.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {searching && (
              <p className={`mt-1 font-body text-xs text-charcoal-soft ${NEW_HINT}`}>Searching…</p>
            )}
          </div>
        )}
        <input type="hidden" name="listing_id" value={selectedListing?.id ?? ''} />
      </div>

      {/* City */}
      <div>
        <label
          htmlFor="city_id"
          className={`block font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide mb-1.5 ${NEW_LABEL}`}
        >
          City{' '}
          <span className="font-normal text-charcoal-faint normal-case look-new:hidden">
            (leave blank for all cities)
          </span>
          <OptionalMark />
        </label>
        <FormHint id="city_id-hint" next="Leave as is to show in all cities." />
        <select
          id="city_id"
          aria-describedby="city_id-hint"
          name="city_id"
          className={`w-full rounded-lg border border-charcoal/20 px-4 py-2.5 font-body text-sm text-brand-black focus:outline-none focus:ring-2 focus:ring-amber-gold/40 bg-white ${NEW_FIELD}`}
        >
          <option value="">All cities</option>
          {cities.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Category */}
      <div>
        <label
          htmlFor="category_id"
          className={`block font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide mb-1.5 ${NEW_LABEL}`}
        >
          Category{' '}
          <span className="font-normal text-charcoal-faint normal-case look-new:hidden">
            (leave blank for all categories)
          </span>
          <OptionalMark />
        </label>
        <FormHint id="category_id-hint" next="Leave as is to show in all categories." />
        <select
          id="category_id"
          aria-describedby="category_id-hint"
          name="category_id"
          className={`w-full rounded-lg border border-charcoal/20 px-4 py-2.5 font-body text-sm text-brand-black focus:outline-none focus:ring-2 focus:ring-amber-gold/40 bg-white ${NEW_FIELD}`}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Position */}
      <fieldset>
        <legend
          className={`font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide mb-2 ${NEW_LABEL}`}
        >
          Position{' '}
          <span aria-hidden="true" className="look-new:hidden">
            *
          </span>
        </legend>
        <div className={`flex gap-3 look-new:flex-wrap look-new:gap-x-6 look-new:gap-y-1`}>
          {[1, 2, 3].map((pos) => (
            <label key={pos} className="flex items-center gap-2 cursor-pointer look-new:min-h-11">
              <input
                type="radio"
                name="position"
                value={pos}
                required
                defaultChecked={pos === 1}
                className={`accent-amber-gold ${NEW_TICK}`}
              />
              <span className={`font-body text-sm text-brand-black ${NEW_WORDS}`}>
                Position {pos}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {/* Date range */}
      <div className={`grid grid-cols-2 gap-4 look-new:grid-cols-1 look-new:sm:grid-cols-2`}>
        <div>
          <label
            htmlFor="starts_at"
            className={`block font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide mb-1.5 ${NEW_LABEL}`}
          >
            Starts{' '}
            <span aria-hidden="true" className="look-new:hidden">
              *
            </span>
          </label>
          <input
            id="starts_at"
            type="datetime-local"
            name="starts_at"
            required
            className={`w-full rounded-lg border border-charcoal/20 px-4 py-2.5 font-body text-sm text-brand-black focus:outline-none focus:ring-2 focus:ring-amber-gold/40 ${NEW_FIELD}`}
          />
        </div>
        <div>
          <label
            htmlFor="ends_at"
            className={`block font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide mb-1.5 ${NEW_LABEL}`}
          >
            Ends{' '}
            <span aria-hidden="true" className="look-new:hidden">
              *
            </span>
          </label>
          <input
            id="ends_at"
            type="datetime-local"
            name="ends_at"
            required
            className={`w-full rounded-lg border border-charcoal/20 px-4 py-2.5 font-body text-sm text-brand-black focus:outline-none focus:ring-2 focus:ring-amber-gold/40 ${NEW_FIELD}`}
          />
        </div>
      </div>

      {state.error && (
        <p
          role="alert"
          className={`font-body text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5 ${NEW_ALERT} ${NEW_WORDS}`}
        >
          {state.error}
        </p>
      )}

      <div className={`flex gap-3 pt-2 look-new:flex-wrap`}>
        <button
          type="submit"
          disabled={pending || !selectedListing}
          className={`h-10 px-6 rounded-full bg-brand-black text-white font-body font-bold text-sm hover:bg-charcoal transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${NEW_APPROVE}`}
        >
          {pending ? 'Creating…' : 'Create Placement'}
        </button>
        <Link
          href="/admin/sponsored"
          className={`h-10 px-6 rounded-full border border-charcoal/20 text-brand-black font-body font-bold text-sm hover:bg-charcoal/5 transition-colors inline-flex items-center look-new:h-11 ${NEW_SECONDARY}`}
        >
          Cancel
        </Link>
      </div>
    </form>
  )
}
