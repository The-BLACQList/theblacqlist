// =============================================================================
// Ticket 211: the brand directory, departments and price ranges
// =============================================================================
// The database half (RLS, CHECKs, backfill, down) is pinned in
// tests/migrations/directory-brands-departments.test.ts. Here: the department
// list, the seller form's Department and Type, the admin checks (422
// SOURCE_REQUIRED, the price range), the admin routes, and the slug check that
// spans both product tables.

import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  getAdminSession: vi.fn(),
  writeAuditLog: vi.fn(async () => {}),
  revalidatePath: vi.fn(),
  serviceClient: null as unknown,
}))

vi.mock('@/lib/admin/guard', () => ({
  getAdminSession: h.getAdminSession,
  writeAuditLog: h.writeAuditLog,
}))
vi.mock('next/cache', () => ({ revalidatePath: h.revalidatePath }))
vi.mock('@/lib/supabase/server', () => ({ createServiceClient: () => h.serviceClient }))

import {
  ALL_DEPARTMENTS,
  DEPARTMENT_LABELS,
  DEPARTMENT_TYPES,
  PRODUCT_DEPARTMENTS,
  readDepartmentFields,
} from '@/lib/marketplace/departments'
import {
  SOURCE_REQUIRED,
  brandInputSchema,
  brandSourceMissing,
  dollarsToCents,
  productInputSchema,
} from '@/lib/marketplace/directorySchema'
import { saveDirectoryBrand, saveDirectoryProduct } from '@/lib/marketplace/directoryAdmin'
import { globalSlugTaken, uniqueGlobalSlug } from '@/lib/marketplace/globalSlug'
import { POST as postBrand } from '@/app/api/admin/directory/brands/route'
import { PATCH as patchBrand } from '@/app/api/admin/directory/brands/[id]/route'
import { POST as postProduct } from '@/app/api/admin/directory/products/route'

const BRAND_ID = 'b0000000-0000-4000-8000-000000000001'

// A tiny stand-in for the service client: rows per table, and every insert or
// update it was asked for.
type Row = Record<string, unknown>
function fakeDb(tables: Record<string, Row[]>) {
  const writes: { table: string; op: 'insert' | 'update'; values: Row }[] = []
  const from = (table: string) => {
    const filters: [string, unknown][] = []
    const rows = () => (tables[table] ?? []).filter((r) => filters.every(([k, v]) => r[k] === v))
    const q = {
      select: () => q,
      eq: (k: string, v: unknown) => {
        filters.push([k, v])
        return q
      },
      limit: async () => ({ data: rows(), error: null }),
      maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
      insert: (values: Row) => {
        writes.push({ table, op: 'insert', values })
        const row = { id: 'new-id', ...values }
        return { select: () => ({ single: async () => ({ data: row, error: null }) }) }
      },
      update: (values: Row) => {
        writes.push({ table, op: 'update', values })
        return { eq: async () => ({ error: null }) }
      },
    }
    return q
  }
  return { client: { from }, writes }
}

const validBrand = {
  name: 'Sweet Heat Sauce Co',
  website_url: 'https://sweetheat.example',
  city: 'Atlanta',
  state: 'GA',
  description: '',
  logo_path: null,
  source_url: 'https://news.example/sweet-heat',
  source_note: 'Founder interview, 2024',
  status: 'listed',
}

const validProduct = {
  brand_id: BRAND_ID,
  name: 'Hot Honey',
  department: 'grocery_pantry',
  product_type: 'Sauces & Condiments',
  price_low_cents: 899,
  price_high_cents: 1299,
  size_text: '12 oz',
  status: 'listed',
}

function jsonRequest(body: unknown) {
  return new Request('http://test/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  h.getAdminSession.mockResolvedValue({ user: { id: 'admin-1' }, role: 'admin' })
})

describe('departments', () => {
  it('has the seven product departments in bar order, then Services', () => {
    expect(PRODUCT_DEPARTMENTS).toEqual([
      'grocery_pantry',
      'produce_meat_seafood',
      'beauty_hair',
      'clothing_shoes',
      'home_kitchen',
      'kids_baby',
      'health_wellness',
    ])
    expect(ALL_DEPARTMENTS.map((d) => DEPARTMENT_LABELS[d])).toEqual([
      'Grocery & Pantry',
      'Produce, Meat & Seafood',
      'Beauty & Hair',
      'Clothing & Shoes',
      'Home & Kitchen',
      'Kids & Baby',
      'Health & Wellness',
      'Services',
    ])
  })

  it('gives every department its types, Beauty & Hair as in the ticket', () => {
    for (const d of PRODUCT_DEPARTMENTS) expect(DEPARTMENT_TYPES[d].length).toBeGreaterThan(0)
    expect(DEPARTMENT_TYPES.beauty_hair).toEqual(expect.arrayContaining(['Hair Care', 'Skin & Body', 'Makeup', 'Fragrance']))
    expect(DEPARTMENT_TYPES.clothing_shoes).toEqual(expect.arrayContaining(['Women', 'Men', 'Unisex', 'Kids']))
  })
})

describe('seller form: Department and Type', () => {
  const fd = (dept: string, type: string) => {
    const f = new FormData()
    f.set('department', dept)
    f.set('product_type', type)
    return f
  }

  it('requires both for a new item', () => {
    expect(readDepartmentFields(fd('', ''), 'create').errors).toEqual({
      department: 'Choose a department.',
      product_type: 'Choose a type.',
    })
    expect(readDepartmentFields(fd('beauty_hair', ''), 'create').errors).toEqual({ product_type: 'Choose a type.' })
    expect(readDepartmentFields(fd('beauty_hair', 'Makeup'), 'create')).toEqual({
      department: 'beauty_hair',
      product_type: 'Makeup',
      errors: {},
    })
  })

  it('refuses a type from another department, and a made-up department', () => {
    expect(readDepartmentFields(fd('beauty_hair', 'Seafood'), 'create').errors.product_type).toBeDefined()
    expect(readDepartmentFields(fd('services', 'Makeup'), 'create').errors.department).toBeDefined()
  })

  it('lets an older item be saved with a department and no type yet', () => {
    expect(readDepartmentFields(fd('home_kitchen', ''), 'edit')).toEqual({
      department: 'home_kitchen',
      product_type: null,
      errors: {},
    })
  })
})

describe('admin checks', () => {
  it('a price range with the high end below the low end is rejected', () => {
    const r = productInputSchema.safeParse({ ...validProduct, price_low_cents: 1299, price_high_cents: 899 })
    expect(r.success).toBe(false)
    expect(r.error?.issues[0]?.path).toEqual(['price_high_cents'])
    expect(productInputSchema.safeParse({ ...validProduct, price_low_cents: 0 }).success).toBe(false)
    expect(productInputSchema.safeParse({ ...validProduct, price_high_cents: 899, price_low_cents: 899 }).success).toBe(true)
  })

  it('a listed brand needs both a source link and a note; a draft does not', () => {
    const parse = (o: object) => brandInputSchema.parse({ ...validBrand, ...o })
    expect(brandSourceMissing(parse({}))).toBe(false)
    expect(brandSourceMissing(parse({ source_url: '' }))).toBe(true)
    expect(brandSourceMissing(parse({ source_note: '   ' }))).toBe(true)
    expect(brandSourceMissing(parse({ source_url: '', source_note: '', status: 'draft' }))).toBe(false)
  })

  it('reads typed dollars as cents', () => {
    expect(dollarsToCents('4.99')).toBe(499)
    expect(dollarsToCents('$12')).toBe(1200)
    expect(dollarsToCents('1,250.5')).toBe(125050)
    expect(dollarsToCents('abc')).toBeNaN()
  })
})

describe('saving a brand', () => {
  it('answers 422 SOURCE_REQUIRED and writes nothing when listed without a source', async () => {
    const db = fakeDb({})
    h.serviceClient = db.client
    const res = await saveDirectoryBrand('admin-1', { ...validBrand, source_url: '', source_note: '' })
    expect(res.status).toBe(422)
    expect(res.body).toMatchObject({
      code: SOURCE_REQUIRED,
      fieldErrors: { source_url: expect.any(String), source_note: expect.any(String) },
    })
    expect(db.writes).toEqual([])
  })

  it('also refuses it on an edit that flips a brand to Listed', async () => {
    const db = fakeDb({ directory_brands: [{ id: BRAND_ID, slug: 'x' }] })
    h.serviceClient = db.client
    const res = await saveDirectoryBrand('admin-1', { ...validBrand, source_note: '' }, BRAND_ID)
    expect(res).toMatchObject({ status: 422, body: { code: SOURCE_REQUIRED } })
    expect(db.writes).toEqual([])
  })

  it('creates a brand with a slug, who made it, and an audit row', async () => {
    const db = fakeDb({ directory_brands: [] })
    h.serviceClient = db.client
    const res = await saveDirectoryBrand('admin-1', validBrand)
    expect(res.status).toBe(201)
    expect(db.writes[0]).toMatchObject({
      table: 'directory_brands',
      op: 'insert',
      values: { slug: 'sweet-heat-sauce-co', created_by: 'admin-1', status: 'listed', description: null },
    })
    expect(h.writeAuditLog).toHaveBeenCalledWith(expect.objectContaining({ action: 'directory_brand_created' }))
  })
})

describe('saving a directory product', () => {
  it('gives it a slug free in both product tables', async () => {
    const db = fakeDb({
      directory_brands: [{ id: BRAND_ID, slug: 'sweet-heat' }],
      marketplace_products: [{ id: 'm1', global_slug: 'sweet-heat-hot-honey' }],
      directory_products: [],
    })
    h.serviceClient = db.client
    const res = await saveDirectoryProduct('admin-1', validProduct)
    expect(res.status).toBe(201)
    expect(db.writes[0]?.values.global_slug).toBe('sweet-heat-hot-honey-2')
  })

  it('refuses a type outside the department', async () => {
    h.serviceClient = fakeDb({}).client
    const res = await saveDirectoryProduct('admin-1', { ...validProduct, product_type: 'Makeup' })
    expect(res).toMatchObject({ status: 400, body: { fieldErrors: { product_type: expect.any(String) } } })
  })
})

describe('global slugs span both tables', () => {
  it('sees a slug used by either table, but not the row being edited', async () => {
    const db = fakeDb({
      marketplace_products: [{ id: 'm1', global_slug: 'a' }],
      directory_products: [{ id: 'd1', global_slug: 'b' }],
    })
    const client = db.client as never
    expect(await globalSlugTaken(client, 'a')).toBe(true)
    expect(await globalSlugTaken(client, 'b')).toBe(true)
    expect(await globalSlugTaken(client, 'b', 'd1')).toBe(false)
    expect(await globalSlugTaken(client, 'c')).toBe(false)
    expect(await uniqueGlobalSlug(client, 'b')).toBe('b-2')
  })
})

describe('admin routes', () => {
  it('turn away anyone who is not an admin', async () => {
    h.getAdminSession.mockResolvedValue(null)
    h.serviceClient = fakeDb({}).client
    expect((await postBrand(jsonRequest(validBrand))).status).toBe(401)
    expect((await postProduct(jsonRequest(validProduct))).status).toBe(401)
  })

  it('POST brands returns 422 SOURCE_REQUIRED for a listed brand with an empty source', async () => {
    h.serviceClient = fakeDb({}).client
    const res = await postBrand(jsonRequest({ ...validBrand, source_url: '' }))
    expect(res.status).toBe(422)
    expect(await res.json()).toMatchObject({ code: 'SOURCE_REQUIRED' })
  })

  it('PATCH brands returns 404 for a brand that does not exist', async () => {
    h.serviceClient = fakeDb({ directory_brands: [] }).client
    const res = await patchBrand(jsonRequest(validBrand), { params: Promise.resolve({ id: BRAND_ID }) })
    expect(res.status).toBe(404)
  })

  it('POST products returns 400 for a backwards price range', async () => {
    h.serviceClient = fakeDb({ directory_brands: [{ id: BRAND_ID, slug: 'x' }] }).client
    const res = await postProduct(jsonRequest({ ...validProduct, price_low_cents: 500, price_high_cents: 400 }))
    expect(res.status).toBe(400)
  })
})
