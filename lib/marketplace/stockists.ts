// Ticket 213: stores and stockists, added by the brand and reviewed.
//
// A stockist row says one store carries one product. Three people add them:
// the seller on /dashboard/products/[id]/edit, a claimed directory brand on
// /dashboard/brand/[brandId] (ticket 212), and the founder in admin. Every new
// row is pending until the founder approves it. Approval dates the row with the
// day the brand reported it ("Reported by the brand · updated {date}", shown
// by 217). The brand keeps it current with Still There, which moves the date to
// today and clears a shopper's report. Changing which store it is means
// removing the row and adding a new one, which waits for review again.
//
// "Tell us it's not there" (POST /api/marketplace/stockists/[id]/report) sets
// reported_missing_at on an approved row. Nothing about the shopper is kept.
//
// Owner writes (add, remove) run on the signed-in client, so RLS enforces
// ownership as well as the checks here. Stores, review, Still There and reports
// run on the service role after these checks: those tables and columns have no
// write policies for anyone else.

import { z } from 'zod'

import { geocodeAddress } from '@/lib/listings/geocode'
import type { createServiceClient } from '@/lib/supabase/server'

import { fieldErrors } from './directorySchema'

type Db = ReturnType<typeof createServiceClient>

// ─── Freshness ───────────────────────────────────────────────────────────────

export const STOCKIST_STALE_DAYS = 90
const DAY_MS = 24 * 60 * 60 * 1000

export type StockistFreshness = 'current' | 'stale' | 'reported'

/**
 * A reported row is "reported" until the brand updates it; otherwise a row
 * whose brand date is over 90 days old is "stale". Both show amber (States
 * board). A row with no date yet (pending) counts as current: it isn't shown.
 */
export function stockistFreshness(
  row: { brand_updated_at: string | null; reported_missing_at: string | null },
  now: Date = new Date()
): StockistFreshness {
  if (row.reported_missing_at) return 'reported'
  if (!row.brand_updated_at) return 'current'
  const age = now.getTime() - new Date(row.brand_updated_at).getTime()
  return age > STOCKIST_STALE_DAYS * DAY_MS ? 'stale' : 'current'
}

export const FRESHNESS_LABEL: Record<Exclude<StockistFreshness, 'current'>, string> = {
  stale: 'Not Updated in 3 Months',
  reported: 'A Shopper Said It’s Not There',
}

export const STOCKIST_STATUS_LABEL: Record<string, string> = {
  pending: 'Waiting for Review',
  approved: 'Showing',
  declined: 'Not Approved',
}

// ─── Stores ──────────────────────────────────────────────────────────────────

/**
 * The same expression as stores.match_key in
 * 20261231000000_stores_stockists.sql, so a lookup here finds the row the
 * unique index guards. tests/migrations/stores-stockists.test.ts pins the two
 * together.
 */
export function storeMatchKey(s: { kind: 'physical' | 'online'; address?: string | null; zip?: string | null; url?: string | null }): string {
  if (s.kind === 'physical') {
    const addr = (s.address ?? '').toLowerCase().replace(/[.'’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
    const zip = (s.zip ?? '').replace(/[^0-9]/g, '').slice(0, 5)
    return `${addr}|${zip}`
  }
  const url = (s.url ?? '').trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '')
  return `url|${url}`
}

const text = (max: number, label: string) =>
  z
    .string()
    .trim()
    .min(1, `Enter the ${label}.`)
    .max(max, `Keep the ${label} to ${max} characters or fewer.`)

const optionalText = (max: number) =>
  z
    .union([z.string().trim().max(max, `Keep it to ${max} characters or fewer.`), z.null()])
    .optional()
    .transform((v) => (v ? v : null))

const physicalStore = z.object({
  kind: z.literal('physical'),
  name: text(120, 'store name'),
  banner: optionalText(80),
  address: text(200, 'street address'),
  city: text(80, 'city'),
  state: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2}$/, 'Use the 2-letter state, like GA.')
    .transform((s) => s.toUpperCase()),
  zip: z
    .string()
    .trim()
    .regex(/^[0-9]{5}(-[0-9]{4})?$/, 'Enter a 5-digit ZIP code.'),
})

const onlineStore = z.object({
  kind: z.literal('online'),
  name: text(120, 'store name'),
  banner: optionalText(80),
  url: z
    .string()
    .trim()
    .url('Enter the store’s web address, starting with https://')
    .refine((u) => u.startsWith('https://'), 'Enter the store’s web address, starting with https://')
    .refine((u) => /^https:\/\/[^\s/]+\.[^\s]+$/.test(u), 'Enter the store’s web address, starting with https://'),
})

export const storeInputSchema = z.discriminatedUnion('kind', [physicalStore, onlineStore], {
  error: () => 'Pick In a Store or Online.',
})
export type StoreInput = z.infer<typeof storeInputSchema>

/** FormData → the raw store object. Empty fields are left out. */
export function storeFromForm(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {}
  for (const key of ['kind', 'name', 'banner', 'address', 'city', 'state', 'zip', 'url']) {
    const v = formData.get(key)?.toString().trim()
    if (v) out[key] = v
  }
  return out
}

type Geocode = (input: { address: string; city?: string | null; state?: string | null; zip?: string | null }) => Promise<{ lat: number; lng: number } | null>

type StoreResult = { ok: true; storeId: string } | { ok: false; code: 'STORE_CLOSED' | 'DB_ERROR'; error: string }

/**
 * The store with this address (or url), created the first time anyone names
 * it. A physical store is geocoded once, when created; a failed lookup leaves
 * it without a pin, as listings do.
 */
export async function findOrCreateStore(
  service: Db,
  store: StoreInput,
  userId: string,
  geocode: Geocode = geocodeAddress
): Promise<StoreResult> {
  const key = storeMatchKey(store)
  const find = async () =>
    (await service.from('stores').select('id, status').eq('match_key', key).maybeSingle()).data as
      | { id: string; status: string }
      | null

  const existing = await find()
  if (existing) {
    if (existing.status === 'closed') {
      return { ok: false, code: 'STORE_CLOSED', error: 'That store is marked closed. Contact us if it has reopened.' }
    }
    return { ok: true, storeId: existing.id }
  }

  const row =
    store.kind === 'physical'
      ? { kind: 'physical', name: store.name, banner: store.banner, address: store.address, city: store.city, state: store.state, zip: store.zip }
      : { kind: 'online', name: store.name, banner: store.banner, url: store.url }
  const { data, error } = await service
    .from('stores')
    .insert({ ...row, created_by: userId, updated_by: userId })
    .select('id')
    .single()
  if (error) {
    // 23505: someone named the same store a moment ago.
    if (error.code === '23505') {
      const raced = await find()
      if (raced) return { ok: true, storeId: raced.id }
    }
    return { ok: false, code: 'DB_ERROR', error: 'Could not save the store. Try again.' }
  }

  if (store.kind === 'physical') {
    const pin = await geocode({ address: store.address, city: store.city, state: store.state, zip: store.zip }).catch(() => null)
    if (pin) await service.from('stores').update({ lat: pin.lat, lng: pin.lng }).eq('id', data.id)
  }
  return { ok: true, storeId: data.id }
}

// ─── Products ────────────────────────────────────────────────────────────────

export type StockistProduct = { kind: 'marketplace' | 'directory'; id: string }

export const productColumn = (p: StockistProduct) =>
  p.kind === 'marketplace' ? ('marketplace_product_id' as const) : ('directory_product_id' as const)

/** Both product columns, exactly one set, for an insert. */
export const productIds = (p: StockistProduct) => ({
  marketplace_product_id: p.kind === 'marketplace' ? p.id : null,
  directory_product_id: p.kind === 'directory' ? p.id : null,
})

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function productFromForm(formData: FormData): StockistProduct | null {
  const kind = formData.get('product_kind')?.toString()
  const id = formData.get('product_id')?.toString() ?? ''
  if ((kind !== 'marketplace' && kind !== 'directory') || !UUID.test(id)) return null
  return { kind, id }
}

function one<T>(value: unknown): T | null {
  if (Array.isArray(value)) return (value[0] as T | undefined) ?? null
  return (value as T | null | undefined) ?? null
}

/**
 * True when the person owns the product: the seller product's page is theirs,
 * or they hold the directory brand (212). Same rule as the SQL
 * stockist_product_owned(), checked here first for a clear message.
 */
export async function ownsStockistProduct(service: Db, userId: string, product: StockistProduct): Promise<boolean> {
  if (product.kind === 'marketplace') {
    const { data } = await service
      .from('marketplace_products')
      .select('id, listings!inner(owner_user_id, deleted_at)')
      .eq('id', product.id)
      .maybeSingle()
    const listing = one<{ owner_user_id: string | null; deleted_at: string | null }>(data?.listings)
    return !!listing && listing.owner_user_id === userId && !listing.deleted_at
  }
  const { data } = await service
    .from('directory_products')
    .select('id, directory_brands!inner(claimed_by)')
    .eq('id', product.id)
    .maybeSingle()
  return one<{ claimed_by: string | null }>(data?.directory_brands)?.claimed_by === userId
}

// ─── Adding ──────────────────────────────────────────────────────────────────

export type StockistResult =
  | { ok: true }
  | {
      ok: false
      code:
        | 'VALIDATION_ERROR'
        | 'NOT_YOURS'
        | 'NOT_FOUND'
        | 'ALREADY_LISTED'
        | 'STORE_CLOSED'
        | 'NOT_APPROVED'
        | 'NOT_PENDING'
        | 'SELF_REVIEW'
        | 'DB_ERROR'
      error: string
      fieldErrors?: Record<string, string>
    }

export const STOCKIST_MESSAGES = {
  NOT_YOURS: 'You can add stores only to your own products.',
  NOT_FOUND: 'That store row could not be found.',
  ALREADY_LISTED: 'That store is already on this product’s list.',
  NOT_APPROVED: 'This store is still waiting for review.',
  NOT_PENDING: 'This store row has already been answered.',
  SELF_REVIEW: 'Someone else reviews the stores you add.',
  DB_ERROR: 'Could not save. Try again.',
} as const

function invalid(error: z.ZodError): StockistResult {
  return { ok: false, code: 'VALIDATION_ERROR', error: 'Please fix the errors below.', fieldErrors: fieldErrors(error) }
}

/**
 * An owner adds a store to one of their products. The row is written on the
 * owner's own client (userDb), so RLS refuses it too if the product isn't
 * theirs; the store itself is found or created with the service role.
 */
export async function addOwnerStockist(opts: {
  userDb: Db
  service: Db
  userId: string
  product: StockistProduct
  store: unknown
  geocode?: Geocode
}): Promise<StockistResult> {
  const parsed = storeInputSchema.safeParse(opts.store)
  if (!parsed.success) return invalid(parsed.error)
  if (!(await ownsStockistProduct(opts.service, opts.userId, opts.product))) {
    return { ok: false, code: 'NOT_YOURS', error: STOCKIST_MESSAGES.NOT_YOURS }
  }

  const store = await findOrCreateStore(opts.service, parsed.data, opts.userId, opts.geocode)
  if (!store.ok) return store

  const { error } = await opts.userDb.from('stockists').insert({
    store_id: store.storeId,
    ...productIds(opts.product),
    status: 'pending',
    source: 'owner',
    submitted_by: opts.userId,
  })
  return insertResult(error)
}

/** The founder adds a store, for a brand that hasn't claimed its entry yet. */
export async function addAdminStockist(opts: {
  service: Db
  adminId: string
  product: StockistProduct
  store: unknown
  geocode?: Geocode
}): Promise<StockistResult> {
  const parsed = storeInputSchema.safeParse(opts.store)
  if (!parsed.success) return invalid(parsed.error)
  const table = opts.product.kind === 'marketplace' ? 'marketplace_products' : 'directory_products'
  const { data: product } = await opts.service.from(table).select('id').eq('id', opts.product.id).maybeSingle()
  if (!product) return { ok: false, code: 'NOT_FOUND', error: 'That product could not be found.' }

  const store = await findOrCreateStore(opts.service, parsed.data, opts.adminId, opts.geocode)
  if (!store.ok) return store

  const { error } = await opts.service.from('stockists').insert({
    store_id: store.storeId,
    ...productIds(opts.product),
    status: 'pending',
    source: 'admin',
    submitted_by: opts.adminId,
  })
  return insertResult(error)
}

function insertResult(error: { code?: string } | null): StockistResult {
  if (!error) return { ok: true }
  if (error.code === '23505') return { ok: false, code: 'ALREADY_LISTED', error: STOCKIST_MESSAGES.ALREADY_LISTED }
  // 42501: RLS refused the row (not their product).
  if (error.code === '42501') return { ok: false, code: 'NOT_YOURS', error: STOCKIST_MESSAGES.NOT_YOURS }
  return { ok: false, code: 'DB_ERROR', error: STOCKIST_MESSAGES.DB_ERROR }
}

// ─── The owner keeps it current ──────────────────────────────────────────────

type StockistRow = {
  id: string
  status: string
  source: string
  submitted_by: string | null
  created_at: string
  marketplace_product_id: string | null
  directory_product_id: string | null
  reported_missing_at: string | null
}

async function loadRow(service: Db, id: string): Promise<StockistRow | null> {
  if (!UUID.test(id)) return null
  const { data } = await service
    .from('stockists')
    .select('id, status, source, submitted_by, created_at, marketplace_product_id, directory_product_id, reported_missing_at')
    .eq('id', id)
    .maybeSingle()
  return (data as StockistRow | null) ?? null
}

const rowProduct = (r: StockistRow): StockistProduct =>
  r.marketplace_product_id
    ? { kind: 'marketplace', id: r.marketplace_product_id }
    : { kind: 'directory', id: r.directory_product_id as string }

/**
 * The brand says the store still carries it: the date moves to today and a
 * shopper's report clears. Only an approved row has a date to move.
 */
export async function markStillThere(service: Db, userId: string, stockistId: string): Promise<StockistResult> {
  const row = await loadRow(service, stockistId)
  if (!row) return { ok: false, code: 'NOT_FOUND', error: STOCKIST_MESSAGES.NOT_FOUND }
  if (!(await ownsStockistProduct(service, userId, rowProduct(row)))) {
    return { ok: false, code: 'NOT_YOURS', error: STOCKIST_MESSAGES.NOT_YOURS }
  }
  if (row.status !== 'approved') return { ok: false, code: 'NOT_APPROVED', error: STOCKIST_MESSAGES.NOT_APPROVED }

  const { data, error } = await service
    .from('stockists')
    .update({ brand_updated_at: new Date().toISOString(), reported_missing_at: null })
    .eq('id', row.id)
    .eq('status', 'approved')
    .select('id')
  if (error) return { ok: false, code: 'DB_ERROR', error: STOCKIST_MESSAGES.DB_ERROR }
  if (!data?.length) return { ok: false, code: 'NOT_APPROVED', error: STOCKIST_MESSAGES.NOT_APPROVED }
  return { ok: true }
}

/** The owner takes a store off the list. Runs on their own client (RLS). */
export async function removeOwnerStockist(userDb: Db, stockistId: string): Promise<StockistResult> {
  if (!UUID.test(stockistId)) return { ok: false, code: 'NOT_FOUND', error: STOCKIST_MESSAGES.NOT_FOUND }
  const { data, error } = await userDb.from('stockists').delete().eq('id', stockistId).select('id')
  if (error) return { ok: false, code: 'DB_ERROR', error: STOCKIST_MESSAGES.DB_ERROR }
  if (!data?.length) return { ok: false, code: 'NOT_YOURS', error: STOCKIST_MESSAGES.NOT_YOURS }
  return { ok: true }
}

// ─── Review ──────────────────────────────────────────────────────────────────

/**
 * Approval dates the row with the day the brand reported it, so a row that
 * waited a week for review doesn't look newer than it is.
 */
export async function approveStockist(service: Db, stockistId: string, adminId: string): Promise<StockistResult> {
  const row = await loadRow(service, stockistId)
  if (!row) return { ok: false, code: 'NOT_FOUND', error: STOCKIST_MESSAGES.NOT_FOUND }
  if (row.status !== 'pending') return { ok: false, code: 'NOT_PENDING', error: STOCKIST_MESSAGES.NOT_PENDING }
  if (row.source === 'owner' && row.submitted_by === adminId) {
    return { ok: false, code: 'SELF_REVIEW', error: STOCKIST_MESSAGES.SELF_REVIEW }
  }
  const { data, error } = await service
    .from('stockists')
    .update({
      status: 'approved',
      reviewed_by: adminId,
      reviewed_at: new Date().toISOString(),
      brand_updated_at: row.created_at,
    })
    .eq('id', row.id)
    .eq('status', 'pending')
    .select('id')
  if (error) return { ok: false, code: 'DB_ERROR', error: STOCKIST_MESSAGES.DB_ERROR }
  if (!data?.length) return { ok: false, code: 'NOT_PENDING', error: STOCKIST_MESSAGES.NOT_PENDING }
  return { ok: true }
}

/**
 * Declines a pending row, or takes down an approved one (a report the founder
 * checked by hand). Either way it stops showing.
 */
export async function declineStockist(service: Db, stockistId: string, adminId: string): Promise<StockistResult> {
  const row = await loadRow(service, stockistId)
  if (!row) return { ok: false, code: 'NOT_FOUND', error: STOCKIST_MESSAGES.NOT_FOUND }
  if (row.status === 'declined') return { ok: false, code: 'NOT_PENDING', error: STOCKIST_MESSAGES.NOT_PENDING }
  if (row.source === 'owner' && row.submitted_by === adminId) {
    return { ok: false, code: 'SELF_REVIEW', error: STOCKIST_MESSAGES.SELF_REVIEW }
  }
  const { data, error } = await service
    .from('stockists')
    .update({ status: 'declined', reviewed_by: adminId, reviewed_at: new Date().toISOString() })
    .eq('id', row.id)
    .in('status', ['pending', 'approved'])
    .select('id')
  if (error) return { ok: false, code: 'DB_ERROR', error: STOCKIST_MESSAGES.DB_ERROR }
  if (!data?.length) return { ok: false, code: 'NOT_PENDING', error: STOCKIST_MESSAGES.NOT_PENDING }
  return { ok: true }
}

// ─── "Tell us it's not there" ────────────────────────────────────────────────

export type ReportResult = { ok: true; wrote: boolean } | { ok: false; code: 'NOT_FOUND' | 'DB_ERROR' }

/**
 * A shopper says the product isn't at that store. `viewerDb` is the caller's
 * own client (signed in or not), so only a row they can see can be reported:
 * approved, on a product shown to the public. The write is one timestamp, and
 * only when the row isn't already reported; nothing about the shopper is kept.
 */
export async function reportStockistMissing(viewerDb: Db, service: Db, stockistId: string): Promise<ReportResult> {
  if (!UUID.test(stockistId)) return { ok: false, code: 'NOT_FOUND' }
  const { data: visible } = await viewerDb
    .from('stockists')
    .select('id, status')
    .eq('id', stockistId)
    .eq('status', 'approved')
    .maybeSingle()
  if (!visible) return { ok: false, code: 'NOT_FOUND' }

  const { data, error } = await service
    .from('stockists')
    .update({ reported_missing_at: new Date().toISOString() })
    .eq('id', stockistId)
    .eq('status', 'approved')
    .is('reported_missing_at', null)
    .select('id')
  if (error) return { ok: false, code: 'DB_ERROR' }
  return { ok: true, wrote: (data?.length ?? 0) > 0 }
}

// ─── Reading ─────────────────────────────────────────────────────────────────

export const STOCKIST_COLUMNS =
  'id, status, source, brand_updated_at, reported_missing_at, created_at, stores(id, name, banner, kind, url, address, city, state, zip, status)'

export type StockistStore = {
  id: string
  name: string
  banner: string | null
  kind: 'physical' | 'online'
  url: string | null
  address: string | null
  city: string | null
  state: string | null
  zip: string | null
  status: string
}

export type StockistListRow = {
  id: string
  status: string
  source: string
  brand_updated_at: string | null
  reported_missing_at: string | null
  created_at: string
  store: StockistStore | null
}

/** One product's rows for its owner, newest first. */
export async function loadProductStockists(db: Db, product: StockistProduct): Promise<StockistListRow[]> {
  const { data } = await db
    .from('stockists')
    .select(STOCKIST_COLUMNS)
    .eq(productColumn(product), product.id)
    .order('created_at', { ascending: false })
  return (data ?? []).map((r) => {
    const { stores, ...rest } = r as unknown as StockistListRow & { stores: unknown }
    return { ...rest, store: one<StockistStore>(stores) }
  })
}

/** "Kroger · 123 Main St, Atlanta, GA 30303" or "Kroger · kroger.com". */
export function storeLine(s: StockistStore): string {
  const where =
    s.kind === 'physical'
      ? [s.address, [s.city, s.state].filter(Boolean).join(', '), s.zip].filter(Boolean).join(', ').replace(/, (\d{5})/, ' $1')
      : (s.url ?? '').replace(/^https:\/\/(www\.)?/, '').replace(/\/+$/, '')
  return `${s.name} · ${where}`
}

const SHORT_DATE = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'America/New_York',
})

/** A row as the owner's Where to Buy panel shows it. */
export function ownerPanelRow(row: StockistListRow, now: Date = new Date()) {
  const freshness = row.status === 'approved' ? stockistFreshness(row, now) : 'current'
  return {
    id: row.id,
    status: row.status as 'pending' | 'approved' | 'declined',
    storeLine: row.store ? storeLine(row.store) : 'Store',
    statusLabel: STOCKIST_STATUS_LABEL[row.status] ?? row.status,
    dateLine: row.status === 'approved' && row.brand_updated_at ? `Updated ${SHORT_DATE.format(new Date(row.brand_updated_at))}` : null,
    warning: freshness === 'current' ? null : FRESHNESS_LABEL[freshness],
  }
}
