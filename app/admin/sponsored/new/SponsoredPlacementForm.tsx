'use client'

import { useActionState, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createSponsoredPlacement } from '@/lib/actions/admin/createSponsoredPlacement'
import type { CreateSponsoredPlacementState } from '@/lib/actions/admin/createSponsoredPlacement'
import {
  KIT_ALERT,
  KIT_APPROVE,
  KIT_FIELD,
  KIT_LABEL,
  KIT_SECONDARY,
  KIT_WORDS,
} from '@/components/admin/refresh/buttons'
import {
  FormHint,
  KIT_HINT,
  KIT_NO_EXAMPLE,
  KIT_TICK,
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
        <label htmlFor="listing_search" className={`block font-subhead mb-1.5 ${KIT_LABEL}`}>
          Listing{' '}
        </label>
        <FormHint id="listing_search-hint" text="Search by name, then choose one." />
        {selectedListing ? (
          <div className="flex items-center justify-between border px-4 gap-3 rounded-xl border-[#E7E6EB] bg-[#F4F4F7] py-1">
            <span className={`font-body ${KIT_WORDS}`}>{selectedListing.name}</span>
            <button
              type="button"
              onClick={() => {
                setSelectedListing(null)
                setListingSearch('')
              }}
              className="underline inline-flex min-h-11 min-w-11 items-center font-subhead text-base font-semibold text-amber underline-offset-4 hover:text-ink"
            >
              Change<span className="sr-only inline"> Listing</span>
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
              className={`w-full border font-body focus:outline-none focus:ring-2 focus:ring-amber-gold/40 ${KIT_FIELD} ${KIT_NO_EXAMPLE}`}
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
                      className="w-full text-left px-4 py-2.5 font-body text-brand-black transition-colors min-h-11 text-base hover:bg-[#F4F4F7]"
                    >
                      {l.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {searching && <p className={`mt-1 ${KIT_HINT}`}>Searching…</p>}
          </div>
        )}
        <input type="hidden" name="listing_id" value={selectedListing?.id ?? ''} />
      </div>

      {/* City */}
      <div>
        <label htmlFor="city_id" className={`block font-subhead mb-1.5 ${KIT_LABEL}`}>
          City <OptionalMark />
        </label>
        <FormHint id="city_id-hint" text="Leave as is to show in all cities." />
        <select
          id="city_id"
          aria-describedby="city_id-hint"
          name="city_id"
          className={`w-full border font-body focus:outline-none focus:ring-2 focus:ring-amber-gold/40 ${KIT_FIELD}`}
        >
          <option value="">All Cities</option>
          {cities.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Category */}
      <div>
        <label htmlFor="category_id" className={`block font-subhead mb-1.5 ${KIT_LABEL}`}>
          Category <OptionalMark />
        </label>
        <FormHint id="category_id-hint" text="Leave as is to show in all categories." />
        <select
          id="category_id"
          aria-describedby="category_id-hint"
          name="category_id"
          className={`w-full border font-body focus:outline-none focus:ring-2 focus:ring-amber-gold/40 ${KIT_FIELD}`}
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Position */}
      <fieldset>
        <legend className={`font-subhead mb-2 ${KIT_LABEL}`}>Position </legend>
        <div className="flex flex-wrap gap-x-6 gap-y-1">
          {[1, 2, 3].map((pos) => (
            <label key={pos} className="flex items-center gap-2 cursor-pointer min-h-11">
              <input
                type="radio"
                name="position"
                value={pos}
                required
                defaultChecked={pos === 1}
                className={`${KIT_TICK}`}
              />
              <span className={`font-body ${KIT_WORDS}`}>Position {pos}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {/* Date range */}
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2">
        <div>
          <label htmlFor="starts_at" className={`block font-subhead mb-1.5 ${KIT_LABEL}`}>
            Starts{' '}
          </label>
          <input
            id="starts_at"
            type="datetime-local"
            name="starts_at"
            required
            className={`w-full border font-body focus:outline-none focus:ring-2 focus:ring-amber-gold/40 ${KIT_FIELD}`}
          />
        </div>
        <div>
          <label htmlFor="ends_at" className={`block font-subhead mb-1.5 ${KIT_LABEL}`}>
            Ends{' '}
          </label>
          <input
            id="ends_at"
            type="datetime-local"
            name="ends_at"
            required
            className={`w-full border font-body focus:outline-none focus:ring-2 focus:ring-amber-gold/40 ${KIT_FIELD}`}
          />
        </div>
      </div>

      {state.error && (
        <p role="alert" className={`font-body ${KIT_ALERT} ${KIT_WORDS}`}>
          {state.error}
        </p>
      )}

      <div className="flex gap-3 pt-2 flex-wrap">
        <button
          type="submit"
          disabled={pending || !selectedListing}
          className={`font-body transition-colors disabled:cursor-not-allowed ${KIT_APPROVE}`}
        >
          {pending ? 'Creating…' : 'Create Placement'}
        </button>
        <Link
          href="/admin/sponsored"
          className={`font-body transition-colors h-11 ${KIT_SECONDARY}`}
        >
          Cancel
        </Link>
      </div>
    </form>
  )
}
