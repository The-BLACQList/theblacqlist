import { beforeEach, describe, expect, it, vi } from 'vitest'

// Ticket 314: a page saved on a top-level group while its owner's category
// suggestion is pending must not go live or into review there. Every path that
// publishes or submits a non-job page asks groupHold first: the owner's Submit
// for Review and Publish, the admin's Approve and Put Back, and the (unused)
// one-step submitListingAction. Jobs keep "All {Group}" and are never held.

const LISTING_ID = '22222222-2222-4222-8222-222222222222'
const FOOD = '33333333-3333-4333-8333-333333333333'
const BAKERIES = '44444444-4444-4444-8444-444444444444'

type Row = Record<string, unknown>

const h = vi.hoisted(() => ({
  state: {
    listing: null as Record<string, unknown> | null,
    categories: {} as Record<string, Record<string, unknown>>,
    categoryError: false,
    updates: [] as Array<{ table: string; row: Record<string, unknown> }>,
    inserts: [] as Array<{ table: string; row: Record<string, unknown> }>,
    rpcs: [] as string[],
  },
  transitionToPendingReview: vi.fn(async () => ({ success: true as const })),
}))

function builder(table: string) {
  const filters: Record<string, unknown> = {}
  let op: 'select' | 'insert' | 'update' = 'select'
  const chain: Record<string, unknown> = {}
  const self = () => chain
  chain.select = self
  chain.is = self
  chain.in = self
  chain.limit = self
  chain.delete = self
  chain.eq = (col: string, value: unknown) => {
    filters[col] = value
    return chain
  }
  chain.update = (row: Row) => {
    op = 'update'
    h.state.updates.push({ table, row })
    return chain
  }
  chain.insert = (row: Row) => {
    op = 'insert'
    h.state.inserts.push({ table, row })
    return chain
  }
  chain.maybeSingle = async () => {
    if (table === 'listings') return { data: h.state.listing, error: null }
    if (table === 'categories') {
      if (h.state.categoryError) return { data: null, error: { message: 'boom' } }
      return { data: h.state.categories[String(filters.id)] ?? null, error: null }
    }
    return { data: null, error: null }
  }
  chain.single = async () => ({ data: op === 'insert' ? { id: 'new-row' } : null, error: null })
  chain.then = (resolve: (v: unknown) => unknown) => resolve({ data: null, error: null })
  return chain
}

const client = {
  auth: {
    getUser: async () => ({ data: { user: { id: 'owner-1', email: 'o@example.com' } } }),
    admin: { getUserById: async () => ({ data: { user: null } }) },
  },
  from: (table: string) => builder(table),
  rpc: async (fn: string) => {
    h.state.rpcs.push(fn)
    return { data: 'ok', error: null }
  },
}

vi.mock('next/cache', () => ({ revalidatePath: () => undefined }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => client,
  createServiceClient: () => client,
}))
vi.mock('@/lib/admin/guard', () => ({
  getAdminSession: async () => ({ user: { id: 'admin-1' } }),
  writeAuditLog: async () => undefined,
}))
vi.mock('@/lib/dashboard/guard', () => ({ getOwnerSession: async () => ({ user: { id: 'owner-1' } }) }))
vi.mock('@/lib/account/standing', () => ({ assertCanPost: async () => null }))
vi.mock('@/lib/security/rate-limit', () => ({ checkRateLimit: async () => true }))
vi.mock('@/lib/analytics/server', () => ({ trackServerEvent: () => undefined }))
vi.mock('@/lib/email/resend', () => ({ sendEmail: async () => undefined }))
vi.mock('@/lib/env', () => ({ isFeatureEnabled: () => false }))
vi.mock('@/lib/services/listings/jobGoLive', () => ({ applyJobGoLiveDefaults: async () => undefined }))
vi.mock('@/lib/services/listings/submitJobForReview', () => ({
  submitJobForReview: async () => ({ success: true }),
}))
vi.mock('@/lib/stripe/jobPostings', () => ({
  eventCapMessage: () => '',
  eventQuotaFor: async () => ({ ok: true, value: { atLimit: false, limit: null } }),
  EVENTS_NEED_GROWTH_MESSAGE: '',
}))
vi.mock('@/lib/listings/submitForReview', () => ({
  transitionToPendingReview: h.transitionToPendingReview,
  queueNewSubmission: async () => true,
}))

const { groupHold, OWNER_GROUP_HOLD, ADMIN_GROUP_HOLD } = await import('@/lib/categories/leaf')
const { submitListingForReviewAction } = await import('@/lib/actions/listings/submitListingForReview')
const { updateListingStatusAction } = await import('@/lib/actions/dashboard/updateListingStatus')
const { approveEntityAction } = await import('@/lib/actions/admin/approveEntity')
const { putBackPageAction } = await import('@/lib/actions/admin/unpublishPage')
const { submitListingAction } = await import('@/lib/actions/listings/submitListing')

function form(fields: Record<string, string>): FormData {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}

function setListing(overrides: Row = {}) {
  h.state.listing = {
    id: LISTING_ID,
    name: 'Sweet Auburn Bread',
    status: 'draft',
    trust_tier: 'claimed',
    slug: 'sweet-auburn-bread',
    entity_type: 'business',
    owner_user_id: 'owner-1',
    submitted_by: null,
    published_at: null,
    source: 'web_form',
    ownership_attested: false,
    created_at: '2026-12-01T00:00:00Z',
    category_id: FOOD,
    cities: { slug: 'atlanta' },
    ...overrides,
  }
}

const statusWrites = () => h.state.updates.filter((u) => u.table === 'listings' && 'status' in u.row)

beforeEach(() => {
  h.state.categories = {
    [FOOD]: { id: FOOD, name: 'Food & Dining', parent_id: null, is_active: true },
    [BAKERIES]: { id: BAKERIES, name: 'Bakeries', parent_id: FOOD, is_active: true },
  }
  h.state.categoryError = false
  h.state.updates = []
  h.state.inserts = []
  h.state.rpcs = []
  h.transitionToPendingReview.mockClear()
  setListing()
})

describe('groupHold', () => {
  const supabase = client as unknown as Parameters<typeof groupHold>[0]

  it('holds a non-job page on a top-level group', async () => {
    expect(await groupHold(supabase, { entity_type: 'business', category_id: FOOD })).toEqual({ held: true })
    expect(await groupHold(supabase, { entity_type: 'event', category_id: FOOD })).toEqual({ held: true })
  })

  it('lets a page on a subcategory through', async () => {
    expect(await groupHold(supabase, { entity_type: 'business', category_id: BAKERIES })).toEqual({
      held: false,
    })
  })

  it('never holds a job, which keeps "All {Group}"', async () => {
    expect(await groupHold(supabase, { entity_type: 'job', category_id: FOOD })).toEqual({ held: false })
  })

  it('leaves a page with no category, or a missing one, to the other checks', async () => {
    expect(await groupHold(supabase, { entity_type: 'business', category_id: null })).toEqual({ held: false })
    expect(await groupHold(supabase, { entity_type: 'business', category_id: 'gone' })).toEqual({ held: false })
  })

  it('reports a failed read instead of guessing', async () => {
    h.state.categoryError = true
    expect(await groupHold(supabase, { entity_type: 'business', category_id: FOOD })).toMatchObject({
      held: 'error',
    })
  })

  it('uses the agreed messages', () => {
    expect(OWNER_GROUP_HOLD).toBe(
      "Your page is waiting on its new category. We'll publish it once that's decided."
    )
    expect(ADMIN_GROUP_HOLD).toBe(
      'This page is on a group. Settle its category request first (Add, Move or Decline).'
    )
  })
})

describe('owner Submit for Review', () => {
  it('refuses a page on a group and leaves it a draft', async () => {
    const res = await submitListingForReviewAction(null, form({ listing_id: LISTING_ID }))
    expect(res).toEqual({ error: OWNER_GROUP_HOLD })
    expect(h.transitionToPendingReview).not.toHaveBeenCalled()
  })

  it('submits a page on a subcategory', async () => {
    setListing({ category_id: BAKERIES })
    const res = await submitListingForReviewAction(null, form({ listing_id: LISTING_ID }))
    expect(res).toEqual({ success: true })
    expect(h.transitionToPendingReview).toHaveBeenCalledOnce()
  })

  it('does not hold a job on "All {Group}"', async () => {
    setListing({ entity_type: 'job' })
    const res = await submitListingForReviewAction(null, form({ listing_id: LISTING_ID }))
    expect(res).toEqual({ success: true })
  })
})

describe('owner Publish', () => {
  it('refuses a page on a group', async () => {
    const res = await updateListingStatusAction(null, form({ listing_id: LISTING_ID, action: 'publish' }))
    expect(res).toEqual({ error: OWNER_GROUP_HOLD })
    expect(statusWrites()).toEqual([])
  })

  it('publishes a page on a subcategory', async () => {
    setListing({ category_id: BAKERIES })
    const res = await updateListingStatusAction(null, form({ listing_id: LISTING_ID, action: 'publish' }))
    expect(res).toEqual({ success: true, status: 'published' })
    expect(statusWrites()).toEqual([{ table: 'listings', row: { status: 'published' } }])
  })

  it('still lets an owner unpublish a page on a group', async () => {
    setListing({ status: 'published' })
    const res = await updateListingStatusAction(null, form({ listing_id: LISTING_ID, action: 'unpublish' }))
    expect(res).toEqual({ success: true, status: 'draft' })
  })
})

describe('admin Approve', () => {
  it('refuses a page on a group', async () => {
    setListing({ status: 'pending' })
    const res = await approveEntityAction(null, form({ listing_id: LISTING_ID }))
    expect(res).toEqual({ error: ADMIN_GROUP_HOLD })
    expect(statusWrites()).toEqual([])
  })

  it('approves a page on a subcategory', async () => {
    setListing({ status: 'pending', category_id: BAKERIES })
    const res = await approveEntityAction(null, form({ listing_id: LISTING_ID }))
    expect(res).toMatchObject({ success: true })
    expect(statusWrites()[0]?.row).toMatchObject({ status: 'published' })
  })

  it('approves a job on "All {Group}"', async () => {
    setListing({ status: 'pending', entity_type: 'job' })
    const res = await approveEntityAction(null, form({ listing_id: LISTING_ID }))
    expect(res).toMatchObject({ success: true })
  })

  it('says so when the category cannot be read, and publishes nothing', async () => {
    setListing({ status: 'pending' })
    h.state.categoryError = true
    const res = await approveEntityAction(null, form({ listing_id: LISTING_ID }))
    expect(res).toMatchObject({ error: expect.stringContaining('Could not check') })
    expect(statusWrites()).toEqual([])
  })
})

describe('admin Put Back', () => {
  it('refuses a page on a group without calling the database function', async () => {
    setListing({ status: 'unpublished' })
    const res = await putBackPageAction(null, form({ listing_id: LISTING_ID, reason: 'Mistake' }))
    expect(res).toEqual({ error: ADMIN_GROUP_HOLD })
    expect(h.state.rpcs).toEqual([])
  })

  it('puts back a page on a subcategory', async () => {
    setListing({ status: 'unpublished', category_id: BAKERIES })
    const res = await putBackPageAction(null, form({ listing_id: LISTING_ID, reason: 'Mistake' }))
    expect(res).toEqual({ success: true })
    expect(h.state.rpcs).toEqual(['admin_put_back_page'])
  })
})

describe('submitListingAction (one step, straight into review)', () => {
  const fields = (categoryId: string, entityType = 'business') =>
    form({
      entity_type: entityType,
      name: 'Sweet Auburn Bread',
      tagline: 'Sourdough baked fresh daily',
      category_id: categoryId,
      description: 'A neighborhood bakery on Auburn Avenue.',
      location_type: 'physical',
      cta_type: 'visit',
    })

  it('refuses a group', async () => {
    const res = await submitListingAction(null, fields(FOOD))
    expect(res).toEqual({
      error: 'Please fix the errors below.',
      fieldErrors: { category_id: 'Pick the closest match inside Food & Dining.' },
    })
    expect(h.state.inserts).toEqual([])
  })

  it('takes a subcategory', async () => {
    await submitListingAction(null, fields(BAKERIES))
    expect(h.state.inserts.find((i) => i.table === 'listings')?.row).toMatchObject({
      category_id: BAKERIES,
      status: 'pending',
    })
  })
})
