import { beforeEach, describe, expect, it, vi } from 'vitest'

// Ticket 314: the admin side of "suggest a new category" never files a page on
// a whole group. "Move to" takes a subcategory only. "Add" creates the new
// category under a top-level group, with the group's levels, last in its group.

const REQUEST_ID = '11111111-1111-4111-8111-111111111111'
const LISTING_ID = '22222222-2222-4222-8222-222222222222'
const FOOD = '33333333-3333-4333-8333-333333333333'
const BAKERIES = '44444444-4444-4444-8444-444444444444'
const RETIRED = '55555555-5555-4555-8555-555555555555'

type Row = Record<string, unknown>

const h = vi.hoisted(() => ({
  state: {
    categories: {} as Record<string, Row>,
    request: null as Row | null,
    inserts: [] as Array<{ table: string; row: Row }>,
    updates: [] as Array<{ table: string; row: Row }>,
    levelsMissing: false,
  },
}))

function builder(table: string) {
  const filters: Record<string, unknown> = {}
  let op: 'select' | 'insert' | 'update' = 'select'
  let written: Row | null = null
  const chain: Record<string, unknown> = {}
  const self = () => chain
  chain.select = self
  chain.order = self
  chain.limit = self
  chain.delete = self
  chain.eq = (col: string, value: unknown) => {
    filters[col] = value
    return chain
  }
  // loadCategoryLevels reads the group's levels with .in('id', [...]).
  chain.in = (col: string, values: unknown[]) => {
    filters[col] = values
    return chain
  }
  chain.insert = (row: Row) => {
    op = 'insert'
    written = row
    h.state.inserts.push({ table, row })
    return chain
  }
  chain.update = (row: Row) => {
    op = 'update'
    written = row
    h.state.updates.push({ table, row })
    return chain
  }
  chain.maybeSingle = async () => {
    if (table === 'category_requests') return { data: h.state.request, error: null }
    if (table === 'listings')
      return {
        data: { id: LISTING_ID, name: 'Sweet Auburn Bread', owner_user_id: 'owner-1', category_id: FOOD },
        error: null,
      }
    if (table === 'categories' && 'parent_id' in filters) {
      // The last sibling in the group, by display_order.
      const siblings = Object.values(h.state.categories)
        .filter((c) => c.parent_id === filters.parent_id)
        .sort((a, b) => Number(b.display_order) - Number(a.display_order))
      return { data: siblings[0] ? { display_order: siblings[0].display_order } : null, error: null }
    }
    if (table === 'categories') return { data: h.state.categories[String(filters.id)] ?? null, error: null }
    return { data: null, error: null }
  }
  chain.single = async () =>
    op === 'insert' && table === 'categories'
      ? { data: { id: 'new-category', name: written?.name }, error: null }
      : { data: null, error: null }
  chain.then = (resolve: (v: unknown) => unknown) => {
    if (table === 'categories' && op === 'select' && Array.isArray(filters.id)) {
      if (h.state.levelsMissing) return resolve({ data: null, error: { code: '42703' } })
      const ids = filters.id as string[]
      return resolve({ data: Object.values(h.state.categories).filter((c) => ids.includes(String(c.id))), error: null })
    }
    if (table === 'category_requests' && op === 'update')
      return resolve({ data: [{ id: REQUEST_ID }], error: null })
    return resolve({ data: null, error: null })
  }
  return chain
}

vi.mock('next/cache', () => ({ revalidatePath: () => undefined }))
vi.mock('@/lib/admin/guard', () => ({
  getAdminSession: async () => ({ user: { id: 'admin-1' } }),
  writeAuditLog: async () => undefined,
}))
vi.mock('@/lib/email/resend', () => ({ sendEmail: async () => undefined }))
vi.mock('@/lib/email/templates/category-request-update', () => ({
  CategoryRequestUpdateEmail: () => null,
}))
vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => ({
    from: (table: string) => builder(table),
    auth: { admin: { getUserById: async () => ({ data: { user: null } }) } },
  }),
}))

const { reviewCategoryRequestAction } = await import('@/lib/actions/admin/reviewCategoryRequest')

function form(fields: Record<string, string>): FormData {
  const fd = new FormData()
  fd.set('request_id', REQUEST_ID)
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}

const categoryInserts = () => h.state.inserts.filter((i) => i.table === 'categories')
const listingUpdates = () => h.state.updates.filter((u) => u.table === 'listings')

beforeEach(() => {
  h.state.categories = {
    [FOOD]: {
      id: FOOD,
      name: 'Food & Dining',
      parent_id: null,
      is_active: true,
      display_order: 1,
      default_level: 'local',
      allowed_levels: ['grower', 'maker', 'supplier', 'local'],
    },
    [BAKERIES]: {
      id: BAKERIES,
      name: 'Bakeries',
      parent_id: FOOD,
      is_active: true,
      display_order: 7,
      default_level: 'local',
      allowed_levels: ['local'],
    },
    [RETIRED]: {
      id: RETIRED,
      name: 'Old Bakeries',
      parent_id: FOOD,
      is_active: false,
      display_order: 9,
      default_level: 'local',
      allowed_levels: ['local'],
    },
  }
  h.state.request = {
    id: REQUEST_ID,
    listing_id: LISTING_ID,
    requested_by: 'owner-1',
    proposed_name: 'sourdough bakeries',
    parent_category_id: FOOD,
    status: 'pending',
  }
  h.state.inserts = []
  h.state.updates = []
  h.state.levelsMissing = false
})

describe('reviewCategoryRequestAction, Move to', () => {
  it('moves the page onto a subcategory', async () => {
    const res = await reviewCategoryRequestAction(null, form({ decision: 'move', category_id: BAKERIES }))
    expect(res).toEqual({ success: true, outcome: 'moved' })
    expect(listingUpdates()).toEqual([{ table: 'listings', row: { category_id: BAKERIES } }])
  })

  it('refuses a whole group and leaves the request open', async () => {
    const res = await reviewCategoryRequestAction(null, form({ decision: 'move', category_id: FOOD }))
    expect(res).toEqual({ error: 'Pick the closest match inside Food & Dining.' })
    expect(h.state.updates).toEqual([])
  })

  it('refuses a retired subcategory', async () => {
    const res = await reviewCategoryRequestAction(null, form({ decision: 'move', category_id: RETIRED }))
    expect(res).toMatchObject({ error: expect.stringContaining('not available') })
    expect(h.state.updates).toEqual([])
  })
})

describe('reviewCategoryRequestAction, Add', () => {
  it('creates the category under the group, last in it, with the group levels', async () => {
    const res = await reviewCategoryRequestAction(null, form({ decision: 'add', name: 'sourdough bakeries' }))
    expect(res).toEqual({ success: true, outcome: 'added' })
    expect(categoryInserts()).toEqual([
      {
        table: 'categories',
        row: {
          name: 'Sourdough Bakeries',
          slug: 'sourdough-bakeries',
          parent_id: FOOD,
          is_active: true,
          display_order: 10,
          default_level: 'local',
          allowed_levels: ['grower', 'maker', 'supplier', 'local'],
        },
      },
    ])
    expect(listingUpdates()).toEqual([{ table: 'listings', row: { category_id: 'new-category' } }])
  })

  it('uses the group when an older request was saved on a subcategory', async () => {
    h.state.request = { ...h.state.request, parent_category_id: BAKERIES }
    const res = await reviewCategoryRequestAction(null, form({ decision: 'add', name: 'Sourdough' }))
    expect(res).toMatchObject({ success: true })
    expect(categoryInserts()[0]?.row).toMatchObject({ parent_id: FOOD })
  })

  it('refuses a request with no group instead of making a new top-level group', async () => {
    h.state.request = { ...h.state.request, parent_category_id: null }
    const res = await reviewCategoryRequestAction(null, form({ decision: 'add', name: 'Sourdough' }))
    expect(res).toMatchObject({ error: expect.stringContaining('no group') })
    expect(categoryInserts()).toEqual([])
  })

  it('refuses when the group is no longer active', async () => {
    h.state.categories[FOOD] = { ...h.state.categories[FOOD], is_active: false }
    const res = await reviewCategoryRequestAction(null, form({ decision: 'add', name: 'Sourdough' }))
    expect(res).toMatchObject({ error: expect.stringContaining('not available') })
    expect(categoryInserts()).toEqual([])
  })

  it('still adds the category when the level columns are missing, leaving their defaults', async () => {
    h.state.levelsMissing = true
    const res = await reviewCategoryRequestAction(null, form({ decision: 'add', name: 'Sourdough' }))
    expect(res).toMatchObject({ success: true })
    const row = categoryInserts()[0]?.row ?? {}
    expect(row).toMatchObject({ parent_id: FOOD, display_order: 10 })
    expect(row).not.toHaveProperty('default_level')
    expect(row).not.toHaveProperty('allowed_levels')
  })

  it('starts a group with no subcategories at 1', async () => {
    delete h.state.categories[BAKERIES]
    delete h.state.categories[RETIRED]
    await reviewCategoryRequestAction(null, form({ decision: 'add', name: 'Sourdough' }))
    expect(categoryInserts()[0]?.row).toMatchObject({ display_order: 1 })
  })
})

describe('reviewCategoryRequestAction, Decline and Move', () => {
  const requestUpdates = () => h.state.updates.filter((u) => u.table === 'category_requests')

  it('declines the name and moves the page off the group onto the picked subcategory', async () => {
    const res = await reviewCategoryRequestAction(null, form({ decision: 'decline', category_id: BAKERIES }))
    expect(res).toEqual({ success: true, outcome: 'declined' })
    expect(requestUpdates()[0]?.row).toMatchObject({ status: 'declined', created_category_id: BAKERIES })
    expect(listingUpdates()).toEqual([{ table: 'listings', row: { category_id: BAKERIES } }])
    expect(categoryInserts()).toEqual([])
  })

  it('needs a subcategory picked', async () => {
    const res = await reviewCategoryRequestAction(null, form({ decision: 'decline' }))
    expect(res).toEqual({ error: 'Pick a category to move the page to before declining.' })
    expect(h.state.updates).toEqual([])
  })

  it('refuses a whole group, so Decline never leaves the page on one', async () => {
    const res = await reviewCategoryRequestAction(null, form({ decision: 'decline', category_id: FOOD }))
    expect(res).toEqual({ error: 'Pick the closest match inside Food & Dining.' })
    expect(h.state.updates).toEqual([])
  })

  it('refuses a retired subcategory', async () => {
    const res = await reviewCategoryRequestAction(null, form({ decision: 'decline', category_id: RETIRED }))
    expect(res).toMatchObject({ error: expect.stringContaining('not available') })
    expect(h.state.updates).toEqual([])
  })
})
