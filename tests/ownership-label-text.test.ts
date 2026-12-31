// =============================================================================
// lib/constants/listing.ts: ownershipLabelText (ticket 132)
// =============================================================================
// [Decision - founder, 2026-10-19] Creator pages store the same two values.
// Only an ally page is labeled ("Ally Creator"); there is no Black Creator label.
// =============================================================================

import { describe, it, expect } from 'vitest'

import {
  ALLY_ONE_LINER,
  BLACK_INSTITUTION_ONE_LINER,
  OWNERSHIP_LABEL_META,
  SELF_SERVE_OWNERSHIP_LABELS,
  ownershipLabelText,
  ownershipOneLiner,
  shownOwnershipLabel,
  showsHighlight,
} from '@/lib/constants/listing'

describe('ownershipLabelText', () => {
  it('words the ally label for a person on creator pages', () => {
    expect(ownershipLabelText('ally', 'creator')).toBe('Ally Creator')
  })

  it('never words a Black Creator label', () => {
    expect(ownershipLabelText('black_owned', 'creator')).not.toBe('Black Creator')
  })

  it('keeps the business wording on every other type', () => {
    for (const type of ['business', 'restaurant', 'vendor', 'event', null, undefined]) {
      expect(ownershipLabelText('black_owned', type)).toBe(OWNERSHIP_LABEL_META.black_owned.label)
      expect(ownershipLabelText('ally', type)).toBe(OWNERSHIP_LABEL_META.ally.label)
    }
  })
})

// Ticket 508: Black-owned goes unsaid; Ally and Black Institution are named.
describe('shownOwnershipLabel and ownershipOneLiner', () => {
  it('says nothing for a Black-owned page or a value it does not know', () => {
    for (const label of ['black_owned', 'other', '', null, undefined]) {
      expect(shownOwnershipLabel(label)).toBeNull()
      expect(ownershipOneLiner(label)).toBeNull()
    }
  })

  it('names the other two and says what each means', () => {
    expect(shownOwnershipLabel('ally')).toBe('Ally')
    expect(shownOwnershipLabel('ally', 'creator')).toBe('Ally Creator')
    expect(shownOwnershipLabel('black_institution', 'business')).toBe('Black Institution')
    expect(ownershipOneLiner('ally')).toBe(ALLY_ONE_LINER)
    expect(ownershipOneLiner('black_institution')).toBe(BLACK_INSTITUTION_ONE_LINER)
  })

  it('hides a Black-Owned highlight only beside the Black Institution label', () => {
    expect(showsHighlight('black-owned', 'black_institution')).toBe(false)
    expect(showsHighlight('black-owned', 'black_owned')).toBe(true)
    expect(showsHighlight('woman-owned', 'black_institution')).toBe(true)
  })

  it('does not offer Black Institution to someone adding their own page', () => {
    expect(SELF_SERVE_OWNERSHIP_LABELS).toEqual(['black_owned', 'ally'])
  })
})
