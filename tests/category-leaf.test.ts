import { describe, expect, it } from 'vitest'

import { isSubcategory, isTopLevelGroup, pickInsideGroupMessage } from '@/lib/categories/leaf'

// Ticket 314: the shared checks behind subcategory-only filing.
describe('lib/categories/leaf', () => {
  it('a subcategory has a parent and is active', () => {
    expect(isSubcategory({ parent_id: 'p1' })).toBe(true)
    expect(isSubcategory({ parent_id: 'p1', is_active: true })).toBe(true)
    expect(isSubcategory({ parent_id: 'p1', is_active: false })).toBe(false)
    expect(isSubcategory({ parent_id: null })).toBe(false)
    expect(isSubcategory(null)).toBe(false)
  })

  it('a top-level group has no parent and is active', () => {
    expect(isTopLevelGroup({ parent_id: null })).toBe(true)
    expect(isTopLevelGroup({ parent_id: null, is_active: false })).toBe(false)
    expect(isTopLevelGroup({ parent_id: 'p1' })).toBe(false)
    expect(isTopLevelGroup(undefined)).toBe(false)
  })

  it('names the group in the message', () => {
    expect(pickInsideGroupMessage('Food & Dining')).toBe('Pick the closest match inside Food & Dining.')
    expect(pickInsideGroupMessage(' ')).toBe('Pick the closest match inside that group.')
  })
})
