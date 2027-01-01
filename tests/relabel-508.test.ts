// Ticket 508: the relabel tool changes only pages no owner has a say in.
import { describe, expect, it } from 'vitest'
import { skipReason, type Row } from '../scripts/seeding/relabel'

const row = (over: Partial<Row> = {}): Row => ({
  id: '1', slug: 'museum', entity_type: 'business', ownership_label: 'black_owned',
  owner_user_id: null, claim_id: null, trust_tier: 'unclaimed', last_edited_by_owner_at: null, ...over,
})

describe('skipReason', () => {
  it('lets an unclaimed page change, and change back', () => {
    expect(skipReason(row(), 'museum', 'give', 0)).toBeNull()
    expect(skipReason(row({ ownership_label: 'black_institution' }), 'museum', 'undo', 0)).toBeNull()
  })

  it('leaves a page alone once an owner is involved', () => {
    for (const over of [
      { owner_user_id: 'u' }, { claim_id: 'c' }, { trust_tier: 'claimed' }, { last_edited_by_owner_at: '2026-12-01' },
    ]) {
      expect(skipReason(row(over), 'museum', 'give', 0)).toMatch(/owner/)
      expect(skipReason(row({ ...over, ownership_label: 'black_institution' }), 'museum', 'undo', 0)).toMatch(/owner/)
    }
    expect(skipReason(row(), 'museum', 'give', 1)).toMatch(/owner/)
  })

  it('refuses the wrong page, a missing page and a person', () => {
    expect(skipReason(undefined, 'museum', 'give', 0)).toBe('not found')
    expect(skipReason(row({ slug: 'other' }), 'museum', 'give', 0)).toMatch(/other/)
    expect(skipReason(row({ entity_type: 'creator' }), 'museum', 'give', 0)).toMatch(/person/)
  })

  it('does nothing twice, and does not undo a later change', () => {
    expect(skipReason(row({ ownership_label: 'black_institution' }), 'museum', 'give', 0)).toMatch(/already/)
    expect(skipReason(row({ ownership_label: 'ally' }), 'museum', 'undo', 0)).toMatch(/since/)
  })
})
