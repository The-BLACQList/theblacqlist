import { describe, expect, it } from 'vitest'

import {
  RETURN_NOTE_MAX,
  SHOP_ABOUT_MAX,
  VACATION_DEFAULT_NOTE,
  VACATION_NOTE_MAX,
  parseOptionalText,
  parseShippingProfileEdit,
  planProfileDelete,
  profileSummary,
  vacationNote,
} from '@/lib/marketplace/shopSettings'
import { UNAVAILABLE_COPY } from '@/components/marketplace/product/copy'

// Shop round 2, 2e: the rules behind Shop Settings.

describe('parseOptionalText', () => {
  it('trims, keeps line breaks and turns blank into null', () => {
    expect(parseOptionalText('  Hand-poured in Detroit.\r\nSmall batches.  ', 600, 'x')).toEqual({
      ok: true,
      value: 'Hand-poured in Detroit.\nSmall batches.',
    })
    expect(parseOptionalText('   ', 600, 'x')).toEqual({ ok: true, value: null })
    expect(parseOptionalText(null, 600, 'x')).toEqual({ ok: true, value: null })
  })

  it('refuses text over the limit and names it', () => {
    const r = parseOptionalText('a'.repeat(SHOP_ABOUT_MAX + 1), SHOP_ABOUT_MAX, 'About This Shop')
    expect(r).toEqual({ ok: false, error: `Keep About This Shop to ${SHOP_ABOUT_MAX} characters or fewer.` })
    expect(parseOptionalText('a'.repeat(SHOP_ABOUT_MAX), SHOP_ABOUT_MAX, 'x').ok).toBe(true)
  })

  it('matches the database limits', () => {
    expect([SHOP_ABOUT_MAX, RETURN_NOTE_MAX, VACATION_NOTE_MAX]).toEqual([600, 300, 200])
  })
})

describe('parseShippingProfileEdit', () => {
  const form = { name: 'Standard', base: '5', additional: '1', days_min: '1', days_max: '3', free_over: '' }

  it('reads the setup fields and a blank free-over as null', () => {
    expect(parseShippingProfileEdit(form)).toEqual({
      ok: true,
      profile: {
        name: 'Standard',
        base_cents: 500,
        additional_item_cents: 100,
        processing_days_min: 1,
        processing_days_max: 3,
        free_over_cents: null,
      },
    })
  })

  it('reads free shipping over an amount', () => {
    const r = parseShippingProfileEdit({ ...form, free_over: '50' })
    expect(r.ok && r.profile.free_over_cents).toBe(5000)
  })

  it('refuses a zero, negative or unreadable free-over', () => {
    for (const free_over of ['0', '-5', 'lots']) {
      expect(parseShippingProfileEdit({ ...form, free_over }).ok).toBe(false)
    }
  })

  it('keeps the setup errors', () => {
    expect(parseShippingProfileEdit({ ...form, name: ' ' }).ok).toBe(false)
    expect(parseShippingProfileEdit({ ...form, days_min: '4', days_max: '2' }).ok).toBe(false)
  })
})

describe('profileSummary', () => {
  const p = { base_cents: 500, additional_item_cents: 100, free_over_cents: null, processing_days_min: 1, processing_days_max: 3 }

  it('reads as one line', () => {
    expect(profileSummary(p)).toBe('$5.00 First Item · $1.00 Each Extra Item · Ships in 1 to 3 Days')
    expect(profileSummary({ ...p, free_over_cents: 5000 })).toBe(
      '$5.00 First Item · $1.00 Each Extra Item · Ships in 1 to 3 Days · Free Over $50.00'
    )
  })

  it('says free shipping and free extra items plainly', () => {
    expect(profileSummary({ ...p, base_cents: 0, additional_item_cents: 0 })).toBe('Free Shipping · Ships in 1 to 3 Days')
    expect(profileSummary({ ...p, additional_item_cents: 0 })).toBe('$5.00 First Item · Extra Items Ship Free · Ships in 1 to 3 Days')
  })

  it('says one day or the same number of days once', () => {
    expect(profileSummary({ ...p, processing_days_min: 1, processing_days_max: 1 })).toContain('Ships in 1 Day')
    expect(profileSummary({ ...p, processing_days_min: 2, processing_days_max: 2 })).toContain('Ships in 2 Days')
  })
})

describe('planProfileDelete', () => {
  const profiles = [
    { id: 'a', is_default: true },
    { id: 'b', is_default: false },
    { id: 'c', is_default: false },
  ]

  it('deletes an unused profile without moving anything', () => {
    expect(planProfileDelete({ profileId: 'b', profiles, productsUsing: 0, moveTo: null })).toEqual({
      ok: true,
      moveTo: null,
      newDefault: null,
    })
  })

  it('moves products to the picked profile', () => {
    expect(planProfileDelete({ profileId: 'b', profiles, productsUsing: 3, moveTo: 'c' })).toEqual({
      ok: true,
      moveTo: 'c',
      newDefault: null,
    })
  })

  it('asks where products go when none was picked', () => {
    const r = planProfileDelete({ profileId: 'b', profiles, productsUsing: 2, moveTo: null })
    expect(r).toEqual({ ok: false, error: 'Pick the shipping profile its products move to.' })
    // A profile on another page, or the one being deleted, is not a pick.
    expect(planProfileDelete({ profileId: 'b', profiles, productsUsing: 2, moveTo: 'b' }).ok).toBe(false)
    expect(planProfileDelete({ profileId: 'b', profiles, productsUsing: 2, moveTo: 'zz' }).ok).toBe(false)
  })

  it('refuses to leave products with no profile', () => {
    const r = planProfileDelete({ profileId: 'a', profiles: [profiles[0]!], productsUsing: 1, moveTo: null })
    expect(r.ok).toBe(false)
    expect(!r.ok && r.error).toMatch(/^1 product uses this profile\. Add another shipping profile first/)
  })

  it('hands the default on when the default goes', () => {
    expect(planProfileDelete({ profileId: 'a', profiles, productsUsing: 1, moveTo: 'c' })).toMatchObject({ ok: true, newDefault: 'c' })
    expect(planProfileDelete({ profileId: 'a', profiles, productsUsing: 0, moveTo: null })).toMatchObject({ ok: true, newDefault: 'b' })
    expect(planProfileDelete({ profileId: 'a', profiles: [profiles[0]!], productsUsing: 0, moveTo: null })).toMatchObject({
      ok: true,
      newDefault: null,
    })
  })

  it('says a profile already gone', () => {
    expect(planProfileDelete({ profileId: 'x', profiles, productsUsing: 0, moveTo: null }).ok).toBe(false)
  })
})

describe('vacation note', () => {
  it('uses the seller note, else a friendly default', () => {
    expect(vacationNote('Back on January 5.')).toBe('Back on January 5.')
    expect(vacationNote('  ')).toBe(VACATION_DEFAULT_NOTE)
    expect(vacationNote(null)).toBe(VACATION_DEFAULT_NOTE)
  })
})

describe('copy rules', () => {
  const copy = [VACATION_DEFAULT_NOTE, UNAVAILABLE_COPY.awayTitle]
  it('avoids the banned words and marks', () => {
    for (const line of copy) {
      expect(line).not.toMatch(/\b(verified|confirmed|all|every|only)\b|100%|—|\(|\)/i)
    }
  })
})
