// =============================================================================
// createReceiptSubmissionAction — receipt intake
// =============================================================================
// This suite exists because three defects shipped together and none of them
// were visible from the UI:
//
//   * uploads targeted a bucket named 'receipts'; the only receipt bucket that
//     has ever existed is 'receipt-uploads'
//   * the resulting "Bucket not found" error was swallowed and the row inserted
//     with file_path = null, so the form reported success while the photo was
//     never stored
//   * the INSERT error branch logged nothing, and a handled `return { error }`
//     never reaches Vercel's runtime-error table — so a real production failure
//     left no trace anywhere
//
// The bucket name and the no-silent-discard behaviour are the two things most
// likely to regress, so they are asserted directly rather than through a mock
// that would accept any bucket.
// =============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const h = vi.hoisted(() => {
  const state: {
    user: { id: string } | null
    uploadError: { message: string } | null
    insertError: { code?: string; message: string; details?: string; hint?: string } | null
    removeError: { message: string } | null
  } = { user: null, uploadError: null, insertError: null, removeError: null }

  // Records what actually reached Supabase so the test can assert on the
  // bucket name and storage path rather than trusting the call happened.
  const calls: {
    uploadBucket: string | null
    uploadPath: string | null
    uploadContentType: string | null
    inserted: Record<string, unknown> | null
    removed: string[]
  } = {
    uploadBucket: null,
    uploadPath: null,
    uploadContentType: null,
    inserted: null,
    removed: [],
  }

  const createClient = vi.fn(async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
  }))

  const createServiceClient = vi.fn(() => ({
    storage: {
      from(bucket: string) {
        return {
          async upload(path: string, _file: unknown, opts: { contentType: string }) {
            calls.uploadBucket = bucket
            calls.uploadPath = path
            calls.uploadContentType = opts.contentType
            return { error: state.uploadError }
          },
          async remove(paths: string[]) {
            calls.removed.push(...paths)
            return { error: state.removeError }
          },
        }
      },
    },
    from() {
      const builder = {
        insert(row: Record<string, unknown>) {
          calls.inserted = row
          return builder
        },
        select: () => builder,
        single: async () =>
          state.insertError
            ? { data: null, error: state.insertError }
            : { data: { id: 'receipt-1' }, error: null },
      }
      return builder
    },
  }))

  return { state, calls, createClient, createServiceClient }
})

vi.mock('@/lib/supabase/server', () => ({
  createClient: h.createClient,
  createServiceClient: h.createServiceClient,
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
// Ticket 183: the owner's to-verify email runs after the response.
const owner = vi.hoisted(() => ({
  after: vi.fn(),
  sendReceiptToVerifyEmail: vi.fn(async () => {}),
}))
vi.mock('next/server', () => ({ after: owner.after }))
vi.mock('@/lib/email/receiptNotices', () => ({
  sendReceiptToVerifyEmail: owner.sendReceiptToVerifyEmail,
}))

import { createReceiptSubmissionAction } from '@/lib/actions/spend/createReceiptSubmission'
import {
  MAX_RECEIPT_AGE_DAYS,
  MAX_RECEIPT_AMOUNT_CENTS,
  PHOTO_REQUIRED_MESSAGE,
  isoDay,
} from '@/lib/spend/receipt-input'

const USER_ID = '11111111-1111-4111-8111-111111111111'
const LISTING_ID = '22222222-2222-4222-8222-222222222222'

function photo(type = 'image/jpeg', name = 'receipt.jpg'): File {
  return new File([new Uint8Array([1, 2, 3])], name, { type })
}

/** A UTC day relative to today, so the 90-day window never ages a fixture out. */
function daysFromToday(days: number): string {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() + days)
  return isoDay(d)
}

function form(overrides: Record<string, string | File> = {}): FormData {
  const fd = new FormData()
  fd.set('raw_business_name', "Sylvia's Kitchen")
  fd.set('amount_dollars', '42.50')
  fd.set('purchase_date', daysFromToday(-3))
  fd.set('client_idempotency_key', 'idem-1')
  // A new receipt needs a photo (ticket 162), so every fixture carries one.
  fd.set('receipt_file', photo())
  for (const [k, v] of Object.entries(overrides)) {
    if (v === '') fd.delete(k)
    else fd.set(k, v)
  }
  return fd
}


let errorSpy: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  vi.clearAllMocks()
  // The Collective is covered by default (lib/env.ts), so open it for the
  // action's own behavior. The closed case has its own test below.
  vi.stubEnv('FEATURE_COLLECTIVE_OPEN', 'true')
  h.state.user = { id: USER_ID }
  h.state.uploadError = null
  h.state.insertError = null
  h.state.removeError = null
  h.calls.uploadBucket = null
  h.calls.uploadPath = null
  h.calls.uploadContentType = null
  h.calls.inserted = null
  h.calls.removed = []
  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllEnvs()
  errorSpy.mockRestore()
})

describe('auth and validation', () => {
  it('refuses an unauthenticated submission', async () => {
    h.state.user = null
    const res = await createReceiptSubmissionAction(null, form())
    expect(res).toMatchObject({ error: expect.stringContaining('signed in') })
    expect(h.calls.inserted).toBeNull()
  })

  it('requires a business name or a listing', async () => {
    const res = await createReceiptSubmissionAction(null, form({ raw_business_name: '' }))
    expect(res).toMatchObject({ fieldErrors: { raw_business_name: expect.any(String) } })
    expect(h.calls.inserted).toBeNull()
  })

  it('accepts a listing with no typed name', async () => {
    const fd = form({ raw_business_name: '', listing_id: LISTING_ID })
    const res = await createReceiptSubmissionAction(null, fd)
    expect(res).toMatchObject({ success: true })
    expect(h.calls.inserted).toMatchObject({ listing_id: LISTING_ID, raw_business_name: null })
  })

  it.each(['', '0', '-5', 'abc'])('rejects amount %j', async (amount) => {
    const res = await createReceiptSubmissionAction(null, form({ amount_dollars: amount }))
    expect(res).toMatchObject({ fieldErrors: { amount_dollars: expect.any(String) } })
    expect(h.calls.inserted).toBeNull()
  })

  it('converts dollars to integer cents', async () => {
    await createReceiptSubmissionAction(null, form({ amount_dollars: '42.505' }))
    expect(h.calls.inserted).toMatchObject({ amount_cents: 4251 })
  })

  it('requires a purchase date', async () => {
    const res = await createReceiptSubmissionAction(null, form({ purchase_date: '' }))
    expect(res).toMatchObject({ fieldErrors: { purchase_date: expect.any(String) } })
  })

  it('requires an idempotency key', async () => {
    const res = await createReceiptSubmissionAction(null, form({ client_idempotency_key: '' }))
    expect(res).toMatchObject({ error: expect.any(String) })
    expect(h.calls.inserted).toBeNull()
  })

  it('drops a malformed listing_id instead of sending it to Postgres', async () => {
    await createReceiptSubmissionAction(null, form({ listing_id: 'not-a-uuid' }))
    expect(h.calls.inserted).toMatchObject({ listing_id: null })
  })
})

describe('amount and date limits', () => {
  it('keeps the limits as named constants', () => {
    expect(MAX_RECEIPT_AMOUNT_CENTS).toBe(1_000_000)
    expect(MAX_RECEIPT_AGE_DAYS).toBe(90)
  })

  it('accepts exactly $10,000', async () => {
    const res = await createReceiptSubmissionAction(null, form({ amount_dollars: '10000' }))
    expect(res).toMatchObject({ success: true })
    expect(h.calls.inserted).toMatchObject({ amount_cents: 1_000_000 })
  })

  it.each(['10000.01', '25000'])('refuses %s, over $10,000', async (amount) => {
    const res = await createReceiptSubmissionAction(null, form({ amount_dollars: amount }))
    expect(res).toMatchObject({
      fieldErrors: { amount_dollars: 'Enter an amount of $10,000 or less.' },
    })
    expect(h.calls.inserted).toBeNull()
  })

  it('refuses an amount that rounds to $0', async () => {
    const res = await createReceiptSubmissionAction(null, form({ amount_dollars: '0.004' }))
    expect(res).toMatchObject({ fieldErrors: { amount_dollars: expect.any(String) } })
    expect(h.calls.inserted).toBeNull()
  })

  it('accepts today', async () => {
    const res = await createReceiptSubmissionAction(null, form({ purchase_date: daysFromToday(0) }))
    expect(res).toMatchObject({ success: true })
  })

  it('allows one day ahead, for a shopper whose local day is ahead of UTC', async () => {
    const res = await createReceiptSubmissionAction(null, form({ purchase_date: daysFromToday(1) }))
    expect(res).toMatchObject({ success: true })
  })

  it('refuses a date further in the future', async () => {
    const res = await createReceiptSubmissionAction(null, form({ purchase_date: daysFromToday(2) }))
    expect(res).toMatchObject({
      fieldErrors: { purchase_date: "The date can't be in the future." },
    })
    expect(h.calls.inserted).toBeNull()
  })

  it('allows one day of slack past 90 days, for a shopper behind UTC', async () => {
    const res = await createReceiptSubmissionAction(
      null,
      form({ purchase_date: daysFromToday(-(MAX_RECEIPT_AGE_DAYS + 1)) })
    )
    expect(res).toMatchObject({ success: true })
  })

  it('refuses a receipt older than that', async () => {
    const res = await createReceiptSubmissionAction(
      null,
      form({ purchase_date: daysFromToday(-(MAX_RECEIPT_AGE_DAYS + 2)) })
    )
    expect(res).toMatchObject({
      fieldErrors: { purchase_date: 'Add receipts from the last 90 days.' },
    })
    expect(h.calls.inserted).toBeNull()
  })

  it.each(['2026-02-30', 'not-a-date'])('refuses %s as a date', async (date) => {
    const res = await createReceiptSubmissionAction(null, form({ purchase_date: date }))
    expect(res).toMatchObject({ fieldErrors: { purchase_date: expect.any(String) } })
    expect(h.calls.inserted).toBeNull()
  })
})

describe('file upload', () => {
  it('uploads to receipt-uploads — the only receipt bucket that exists', async () => {
    await createReceiptSubmissionAction(null, form({ receipt_file: photo() }))
    expect(h.calls.uploadBucket).toBe('receipt-uploads')
  })

  it('writes a bucket-relative path under the user id, with no redundant prefix', async () => {
    await createReceiptSubmissionAction(null, form({ receipt_file: photo() }))
    expect(h.calls.uploadPath).toMatch(/^11111111-1111-4111-8111-111111111111\/\d+-[0-9a-f-]+\.jpg$/)
    expect(h.calls.uploadPath).not.toContain('receipts/')
  })

  it('stores the uploaded path on the row', async () => {
    await createReceiptSubmissionAction(null, form({ receipt_file: photo() }))
    expect(h.calls.inserted?.file_path).toBe(h.calls.uploadPath)
  })

  it('accepts HEIC — the form promises it and iPhone library picks deliver it', async () => {
    await createReceiptSubmissionAction(null, form({ receipt_file: photo('image/heic', 'IMG.heic') }))
    expect(h.calls.uploadContentType).toBe('image/heic')
    expect(h.calls.uploadPath).toMatch(/\.heic$/)
  })

  it('derives the extension from the MIME type, not the filename', async () => {
    await createReceiptSubmissionAction(null, form({ receipt_file: photo('image/png', 'no-extension') }))
    expect(h.calls.uploadPath).toMatch(/\.png$/)
  })

  it('rejects an unsupported type before touching storage', async () => {
    const res = await createReceiptSubmissionAction(
      null,
      form({ receipt_file: photo('image/gif', 'a.gif') })
    )
    expect(res).toMatchObject({ fieldErrors: { receipt_file: expect.any(String) } })
    expect(h.calls.uploadBucket).toBeNull()
    expect(h.calls.inserted).toBeNull()
  })

  it('surfaces an upload failure instead of silently saving without the photo', async () => {
    h.state.uploadError = { message: 'Bucket not found' }
    const res = await createReceiptSubmissionAction(null, form({ receipt_file: photo() }))
    expect(res).toMatchObject({ error: expect.any(String) })
    // The regression that shipped: this used to insert with file_path = null
    // and report success.
    expect(h.calls.inserted).toBeNull()
    expect(errorSpy).toHaveBeenCalled()
  })

  it('refuses a new receipt with no photo, before storage or the insert', async () => {
    const res = await createReceiptSubmissionAction(null, form({ receipt_file: '' }))
    expect(res).toMatchObject({ fieldErrors: { receipt_file: PHOTO_REQUIRED_MESSAGE } })
    expect(h.calls.uploadBucket).toBeNull()
    expect(h.calls.inserted).toBeNull()
  })

  it('treats an empty file part as no photo', async () => {
    // A browser sends a zero-byte part for an untouched file input.
    const empty = new File([], '', { type: 'application/octet-stream' })
    const res = await createReceiptSubmissionAction(null, form({ receipt_file: empty }))
    expect(res).toMatchObject({ fieldErrors: { receipt_file: PHOTO_REQUIRED_MESSAGE } })
    expect(h.calls.inserted).toBeNull()
  })

  // Ticket 297: 4 MB, under what Vercel lets through.
  it('names the size limit for a file over 4 MB', async () => {
    const big = new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'big.jpg', { type: 'image/jpeg' })
    const res = await createReceiptSubmissionAction(null, form({ receipt_file: big }))
    expect(res).toMatchObject({ fieldErrors: { receipt_file: 'File must be under 4 MB.' } })
    expect(h.calls.uploadBucket).toBeNull()
  })
})

describe('insert failures', () => {
  it('logs the Postgres error so a handled return is not the only evidence', async () => {
    h.state.insertError = { code: '42P01', message: 'relation "receipt_uploads" does not exist' }
    const res = await createReceiptSubmissionAction(null, form())
    expect(res).toMatchObject({ error: "We couldn't add your receipt. Please try again." })
    expect(errorSpy).toHaveBeenCalledWith(
      '[createReceiptSubmission] insert failed:',
      expect.objectContaining({ code: '42P01' })
    )
  })

  it('never logs user-entered text', async () => {
    h.state.insertError = { code: '42P01', message: 'nope' }
    await createReceiptSubmissionAction(null, form({ notes: 'private note' }))
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain('private note')
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain("Sylvia's Kitchen")
  })

  it('reports a duplicate distinctly', async () => {
    h.state.insertError = { code: '23505', message: 'duplicate key' }
    const res = await createReceiptSubmissionAction(null, form())
    expect(res).toMatchObject({ error: expect.stringContaining('already been submitted') })
  })
})

// ─── Storage cleanup ─────────────────────────────────────────────────────────
// The upload happens before the insert, so a failed insert leaves an object in
// the bucket that no row will ever reference. Nothing lists this bucket, and
// account deletion collects paths from `receipt_uploads.file_path` — so an
// object that never reached a row survives even a full account erasure.
//
// Non-vacuity: before the fix no receipt path called `storage.remove` at all,
// so both failure cases below failed on an empty `calls.removed`. The success
// case is the guard in the dangerous direction — a cleanup that ran on the happy
// path would delete the photo of a receipt that saved correctly.
// `[Observed — tests/receipt-submission.test.ts, 2026-08-17]`
describe('storage cleanup', () => {
  it('removes the uploaded object when the insert fails', async () => {
    h.state.insertError = { code: '42P01', message: 'relation does not exist' }
    await createReceiptSubmissionAction(null, form({ receipt_file: photo() }))
    expect(h.calls.removed).toEqual([h.calls.uploadPath])
  })

  it('removes the uploaded object on a duplicate too', async () => {
    // The first submission stored its own distinct path — every path carries a
    // fresh UUID — so this cannot detach the receipt that did save. Leaving it
    // would make a double-submitted form the cheapest way to grow the bucket.
    h.state.insertError = { code: '23505', message: 'duplicate key' }
    await createReceiptSubmissionAction(null, form({ receipt_file: photo() }))
    expect(h.calls.removed).toEqual([h.calls.uploadPath])
  })

  it('removes nothing when the insert succeeds', async () => {
    await createReceiptSubmissionAction(null, form({ receipt_file: photo() }))
    expect(h.calls.removed).toEqual([])
  })

  it('still reports the insert failure when the removal also fails', async () => {
    // Cleanup is compensation, not the user's business. A failed removal must
    // not change the message or replace it with a storage error.
    h.state.insertError = { code: '42P01', message: 'relation does not exist' }
    h.state.removeError = { message: 'Object not found' }
    const res = await createReceiptSubmissionAction(null, form({ receipt_file: photo() }))
    expect(res).toMatchObject({ error: "We couldn't add your receipt. Please try again." })
  })
})

describe('while The Collective is covered', () => {
  it('refuses before touching auth or storage', async () => {
    vi.stubEnv('FEATURE_COLLECTIVE_OPEN', 'false')
    const res = await createReceiptSubmissionAction(null, form())
    expect(res).toMatchObject({ error: "The Collective isn't open yet." })
    expect(h.calls.uploadPath).toBeNull()
  })
})

describe('the business is told a receipt waits for them (ticket 183)', () => {
  it('schedules the to-verify email for a matched business, after the response', async () => {
    vi.stubEnv('FEATURE_OWNER_RECEIPT_REVIEW', 'true')
    const res = await createReceiptSubmissionAction(null, form({ listing_id: LISTING_ID }))
    expect(res).toMatchObject({ success: true })
    expect(owner.after).toHaveBeenCalledTimes(1)
    expect(owner.sendReceiptToVerifyEmail).not.toHaveBeenCalled()
    await (owner.after.mock.calls[0] as unknown as [() => Promise<void>])[0]()
    expect(owner.sendReceiptToVerifyEmail).toHaveBeenCalledWith(expect.anything(), {
      receiptId: 'receipt-1',
      listingId: LISTING_ID,
      uploaderId: USER_ID,
    })
  })

  it('sends nothing for a receipt with no matched business', async () => {
    await createReceiptSubmissionAction(null, form())
    expect(owner.after).not.toHaveBeenCalled()
  })

  it('sends nothing while owner review is closed', async () => {
    await createReceiptSubmissionAction(null, form({ listing_id: LISTING_ID }))
    expect(owner.after).not.toHaveBeenCalled()
  })

  it('sends nothing when the insert fails', async () => {
    vi.stubEnv('FEATURE_OWNER_RECEIPT_REVIEW', 'true')
    h.state.insertError = { code: '23505', message: 'dup' }
    await createReceiptSubmissionAction(null, form({ listing_id: LISTING_ID }))
    expect(owner.after).not.toHaveBeenCalled()
  })
})
