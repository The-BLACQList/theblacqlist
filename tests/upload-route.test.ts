// =============================================================================
// POST /api/upload — the consolidated upload endpoint
// =============================================================================
// Three endpoints were merged into one. The merge is only worth doing if the
// strictest behavior of each survives it, so this suite pins the properties
// that were previously true on one endpoint and false on the others:
//
//   * the stored extension and content-type come from a server-side MIME map,
//     never from `file.name` or an unvalidated client string. /api/upload/
//     [bucket] took both from the client, which let extension, content-type
//     and actual bytes disagree.
//   * every write is ownership-checked. /api/upload/[bucket] had no check at
//     all — any signed-in user could write into a private bucket.
//   * the plan photo limit and the compensating delete apply to every gallery
//     upload, not only the ones that came through the dashboard.
//   * one response shape. The mismatch between `{ data: { path } }` and a
//     caller reading `{ path }` is what silently broke owner verification, so
//     the shape is asserted rather than assumed.
//
// The add-business pre-creation case is pinned deliberately: `entity_id` may
// name a listing row that does not exist yet, and that must stay allowed while
// a row owned by someone else stays denied.
// =============================================================================

import { describe, it, expect, vi, beforeEach } from 'vitest'
import sharp from 'sharp'

const h = vi.hoisted(() => {
  const state: {
    user: { id: string } | null
    listing: { id: string; owner_user_id: string | null; tier: string | null } | null
    /** A row the service role sees but the uploader can't (someone else's draft). */
    hiddenListing: { id: string } | null
    photoCount: number
    uploadError: { message: string } | null
    insertError: { message: string } | null
    rateLimited: boolean
  } = {
    user: null,
    listing: null,
    hiddenListing: null,
    photoCount: 0,
    uploadError: null,
    insertError: null,
    rateLimited: false,
  }

  // What actually reached Supabase. The path and content-type are the whole
  // point of the consolidation, so they are recorded rather than inferred.
  const calls: {
    uploadBucket: string | null
    uploadPath: string | null
    uploadContentType: string | null
    uploadedBytes: Buffer | null
    inserted: Record<string, unknown> | null
    removed: { bucket: string; paths: string[] }[]
  } = {
    uploadBucket: null,
    uploadPath: null,
    uploadContentType: null,
    uploadedBytes: null,
    inserted: null,
    removed: [],
  }

  const createClient = vi.fn(async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    from() {
      const builder: Record<string, unknown> = {}
      const chain = () => builder
      Object.assign(builder, {
        select: chain,
        eq: chain,
        is: chain,
        maybeSingle: async () => ({ data: state.listing, error: null }),
      })
      return builder
    },
  }))

  const createServiceClient = vi.fn(() => ({
    // check_rate_limit answers true while under the limit.
    rpc: async () => ({ data: !state.rateLimited, error: null }),
    storage: {
      from(bucket: string) {
        return {
          async upload(path: string, body: unknown, opts: { contentType: string }) {
            calls.uploadedBytes = Buffer.isBuffer(body) ? body : null
            calls.uploadBucket = bucket
            calls.uploadPath = path
            calls.uploadContentType = opts.contentType
            return { error: state.uploadError }
          },
          async remove(paths: string[]) {
            calls.removed.push({ bucket, paths })
            return { error: null }
          },
        }
      },
    },
    from(table: string) {
      if (table === 'listings') {
        const lookup: Record<string, unknown> = {}
        Object.assign(lookup, {
          select: () => lookup,
          eq: () => lookup,
          maybeSingle: async () => ({ data: state.hiddenListing, error: null }),
        })
        return lookup
      }
      let mode: 'count' | 'order' | 'insert' = 'count'
      const builder: Record<string, unknown> = {}
      const chain = () => builder
      Object.assign(builder, {
        select(_cols: string, opts?: { count?: string; head?: boolean }) {
          if (!opts?.head) mode = mode === 'insert' ? 'insert' : 'order'
          return builder
        },
        insert(row: Record<string, unknown>) {
          mode = 'insert'
          calls.inserted = row
          return builder
        },
        eq: chain,
        order: chain,
        limit: chain,
        async maybeSingle() {
          // The display_order lookup. `null` means an empty gallery.
          return { data: state.photoCount > 0 ? { display_order: state.photoCount - 1 } : null }
        },
        async single() {
          return state.insertError
            ? { data: null, error: state.insertError }
            : { data: { id: 'media-1' }, error: null }
        },
        // The head/count query ends on `.eq()` and is awaited directly.
        then(resolve: (v: { count: number }) => unknown) {
          return Promise.resolve({ count: state.photoCount }).then(resolve)
        },
      })
      return builder
    },
  }))

  return { state, calls, createClient, createServiceClient }
})

vi.mock('@/lib/supabase/server', () => ({
  createClient: h.createClient,
  createServiceClient: h.createServiceClient,
}))

import { POST } from '@/app/api/upload/route'
import type { NextRequest } from 'next/server'

const USER_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_ID = '99999999-9999-4999-8999-999999999999'
const LISTING_ID = '22222222-2222-4222-8222-222222222222'

// Genuine leading bytes per type. Since ledger 6.3 the endpoint reads them, so
// a zero-filled body no longer reaches storage — every case that expects a 201
// needs a real signature, and the mismatch cases build their bodies by hand.
const MAGIC: Record<string, number[]> = {
  'image/jpeg': [0xff, 0xd8, 0xff, 0xe0],
  'image/png': [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  'image/webp': [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50],
  'application/pdf': [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34],
}

// Listing photos are decoded and re-encoded (ticket 127), so an image body must
// be a real image. These are 800x800 pixels (ticket 311 refuses tiny gallery,
// cover and logo images), padded with zeros when a case needs a file of a given
// size; decoders stop at the end of the image data.
const tiny = () => sharp({ create: { width: 800, height: 800, channels: 3, background: '#c9a227' } })
const REAL: Record<string, Uint8Array> = {
  'image/jpeg': new Uint8Array(await tiny().jpeg().toBuffer()),
  'image/png': new Uint8Array(await tiny().png().toBuffer()),
  'image/webp': new Uint8Array(await tiny().webp().toBuffer()),
}

function file(type = 'image/jpeg', name = 'photo.jpg', bytes = 3): File {
  // `bytes: 0` is honoured literally — the empty-file case is a real assertion,
  // not a request for a minimum-size file.
  if (bytes === 0) return new File([], name, { type })
  const magic = REAL[type] ?? MAGIC[type] ?? []
  const body = new Uint8Array(Math.max(bytes, magic.length))
  body.set(magic)
  return new File([body], name, { type })
}

/** A file whose declared type and actual leading bytes disagree, on purpose. */
function mislabelled(actual: string, declaredType: string, name: string): File {
  const magic = MAGIC[actual] ?? []
  return new File([new Uint8Array(magic)], name, { type: declaredType })
}

function req(fields: Record<string, string | File>): NextRequest {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return {
    async formData() {
      return fd
    },
  } as unknown as NextRequest
}

function listingMedia(overrides: Record<string, string | File> = {}): NextRequest {
  return req({
    file: file(),
    bucket: 'listing-media',
    entity_id: LISTING_ID,
    media_role: 'gallery',
    // Ticket 300: every gallery upload carries the owner's "real photos" tick.
    confirm_real: '1',
    ...overrides,
  })
}

function verificationDoc(overrides: Record<string, string | File> = {}): NextRequest {
  return req({
    file: file(),
    bucket: 'verification-docs',
    entity_id: LISTING_ID,
    purpose: 'listing_verification',
    ...overrides,
  })
}

async function body(res: Awaited<ReturnType<typeof POST>>) {
  return (await res.json()) as {
    data?: { path?: string; mediaId?: string }
    error?: string
    code?: string
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  h.state.user = { id: USER_ID }
  h.state.listing = { id: LISTING_ID, owner_user_id: USER_ID, tier: 'premium' }
  h.state.hiddenListing = null
  h.state.photoCount = 0
  h.state.uploadError = null
  h.state.insertError = null
  h.state.rateLimited = false
  h.calls.uploadBucket = null
  h.calls.uploadPath = null
  h.calls.uploadContentType = null
  h.calls.uploadedBytes = null
  h.calls.inserted = null
  h.calls.removed = []
})

describe('authentication', () => {
  it('refuses an anonymous upload before reading the file', async () => {
    h.state.user = null
    const res = await POST(listingMedia())
    expect(res.status).toBe(401)
    expect((await body(res)).code).toBe('AUTH_REQUIRED')
    expect(h.calls.uploadBucket).toBeNull()
  })
})

describe('rate limit', () => {
  it('refuses with 429 RATE_LIMITED and stores nothing once the account is over the limit', async () => {
    h.state.rateLimited = true
    const res = await POST(listingMedia())
    expect(res.status).toBe(429)
    expect(await body(res)).toEqual({
      error: 'Too many uploads. Please wait a few minutes and try again.',
      code: 'RATE_LIMITED',
    })
    expect(h.calls.uploadPath).toBeNull()
  })
})

describe('input validation', () => {
  it('rejects a bucket that is not one of the two allowed', async () => {
    // receipt-uploads used to be reachable here. It is not a typo that it is
    // gone: receipts are written by row-scoped server actions.
    const res = await POST(listingMedia({ bucket: 'receipt-uploads' }))
    expect(res.status).toBe(400)
    expect((await body(res)).code).toBe('VALIDATION_ERROR')
    expect(h.calls.uploadBucket).toBeNull()
  })

  it('rejects a missing file', async () => {
    const res = await POST(req({ bucket: 'listing-media', entity_id: LISTING_ID }))
    expect(res.status).toBe(400)
    expect(h.calls.uploadBucket).toBeNull()
  })

  it('rejects a zero-byte file', async () => {
    const res = await POST(listingMedia({ file: file('image/jpeg', 'empty.jpg', 0) }))
    expect(res.status).toBe(400)
    expect(h.calls.uploadBucket).toBeNull()
  })

  it('rejects an entity_id that is not a UUID', async () => {
    const res = await POST(listingMedia({ entity_id: '../../etc/passwd' }))
    expect(res.status).toBe(400)
    expect(h.calls.uploadBucket).toBeNull()
  })

  it('rejects an unknown media_role', async () => {
    const res = await POST(listingMedia({ media_role: 'banner' }))
    expect(res.status).toBe(400)
    expect(h.calls.uploadBucket).toBeNull()
  })

  it('rejects an unknown purpose', async () => {
    const res = await POST(verificationDoc({ purpose: 'whatever' }))
    expect(res.status).toBe(400)
    expect(h.calls.uploadBucket).toBeNull()
  })
})

describe('MIME and size, per bucket', () => {
  it('rejects a PDF into listing-media — the bucket does not allow it', async () => {
    const res = await POST(listingMedia({ file: file('application/pdf', 'a.pdf') }))
    expect(res.status).toBe(400)
    expect((await body(res)).code).toBe('INVALID_FILE_TYPE')
    expect(h.calls.uploadBucket).toBeNull()
  })

  it('rejects WebP into verification-docs — the bucket does not allow it', async () => {
    const res = await POST(verificationDoc({ file: file('image/webp', 'a.webp') }))
    expect(res.status).toBe(400)
    expect((await body(res)).code).toBe('INVALID_FILE_TYPE')
  })

  it('accepts a PDF into verification-docs', async () => {
    const res = await POST(verificationDoc({ file: file('application/pdf', 'licence.pdf') }))
    expect(res.status).toBe(201)
    expect(h.calls.uploadPath).toMatch(/\.pdf$/)
  })

  it('applies the tighter logo limit, not the bucket default', async () => {
    const big = file('image/png', 'logo.png', 3 * 1024 * 1024)
    const res = await POST(listingMedia({ file: big, media_role: 'logo' }))
    expect(res.status).toBe(413)
    expect((await body(res)).code).toBe('FILE_TOO_LARGE')
  })

  it('accepts at the cover limit what it refuses at the logo limit', async () => {
    const mid = () => file('image/png', 'x.png', 3 * 1024 * 1024)
    const ok = await POST(listingMedia({ file: mid(), media_role: 'cover' }))
    expect(ok.status).toBe(201)
  })
})

describe('the declared type has to match the bytes (ledger 6.3)', () => {
  it('rejects a PDF sent as image/jpeg, and stores nothing', async () => {
    const res = await POST(
      listingMedia({ file: mislabelled('application/pdf', 'image/jpeg', 'photo.jpg') })
    )
    expect(res.status).toBe(400)
    expect((await body(res)).code).toBe('FILE_CONTENT_MISMATCH')
    expect(h.calls.uploadBucket).toBeNull()
  })

  it('rejects a body with no recognised signature at all', async () => {
    // The case the whole check exists for: an HTML document, a script, or an
    // executable, declared as an image and previously stored in a public bucket
    // with an image content-type.
    const script = new File([new TextEncoder().encode('<script>alert(1)</script>')], 'x.png', {
      type: 'image/png',
    })
    const res = await POST(listingMedia({ file: script }))
    expect(res.status).toBe(400)
    expect((await body(res)).code).toBe('FILE_CONTENT_MISMATCH')
    expect(h.calls.uploadBucket).toBeNull()
  })

  it('rejects a mismatch between two types the bucket both allows', async () => {
    // Both jpeg and png pass the bucket MIME check, so this fails only because
    // the bytes were read.
    const res = await POST(
      listingMedia({ file: mislabelled('image/jpeg', 'image/png', 'photo.png') })
    )
    expect(res.status).toBe(400)
    expect((await body(res)).code).toBe('FILE_CONTENT_MISMATCH')
  })

  it('runs before any row is read, so a mismatch outranks a permission denial', async () => {
    h.state.listing = { id: LISTING_ID, owner_user_id: OTHER_ID, tier: 'premium' }
    const res = await POST(
      listingMedia({ file: mislabelled('application/pdf', 'image/jpeg', 'photo.jpg') })
    )
    expect((await body(res)).code).toBe('FILE_CONTENT_MISMATCH')
    expect(res.status).toBe(400)
  })

  it('refuses a photo whose first bytes are right but whose image data is not', async () => {
    // The signature check alone passes this; decoding it is what fails.
    const fake = new File([new Uint8Array([...MAGIC['image/jpeg']!, ...new Array(256).fill(0)])], 'photo.jpg', {
      type: 'image/jpeg',
    })
    const res = await POST(listingMedia({ file: fake }))
    expect(res.status).toBe(400)
    expect(await body(res)).toEqual({
      error: 'We could not read that image. Re-save it as a JPEG or PNG and try again.',
      code: 'INVALID_IMAGE',
    })
    expect(h.calls.uploadBucket).toBeNull()
  })

  it('stores listing photos without their EXIF data', async () => {
    const withGps = await tiny().withExif({ IFD0: { Make: 'TestPhone' } }).jpeg().toBuffer()
    await POST(listingMedia({ file: new File([new Uint8Array(withGps)], 'photo.jpg', { type: 'image/jpeg' }) }))
    expect(h.calls.uploadBucket).toBe('listing-media')
    expect(h.calls.uploadedBytes?.includes(Buffer.from('TestPhone'))).toBe(false)
  })

  it('accepts a genuine WebP, whose marker sits at byte 8 rather than byte 0', async () => {
    const res = await POST(listingMedia({ file: file('image/webp', 'photo.webp') }))
    expect(res.status).toBe(201)
    expect(h.calls.uploadPath).toMatch(/\.webp$/)
  })

  it('accepts a genuine PDF into verification-docs', async () => {
    const res = await POST(verificationDoc({ file: file('application/pdf', 'licence.pdf') }))
    expect(res.status).toBe(201)
  })
})

describe('the stored path and content-type are server-controlled', () => {
  it('derives the extension from the MIME map, never from the filename', async () => {
    // The old endpoint took `.pop()` off the client's filename. A file claiming
    // to be a PNG while named `.php` stored as `.php`.
    await POST(listingMedia({ file: file('image/png', 'payload.php') }))
    expect(h.calls.uploadPath).toMatch(/\.png$/)
    expect(h.calls.uploadPath).not.toContain('php')
  })

  it('does not carry the client filename into the stored path at all', async () => {
    await POST(listingMedia({ file: file('image/jpeg', 'my holiday photo.jpg') }))
    expect(h.calls.uploadPath).not.toContain('holiday')
  })

  it('writes listing media under the listing and its role', async () => {
    await POST(listingMedia({ media_role: 'logo' }))
    expect(h.calls.uploadPath).toMatch(new RegExp(`^listings/${LISTING_ID}/logo/`))
  })

  it('separates listing verification from claim uploads by path', async () => {
    await POST(verificationDoc())
    expect(h.calls.uploadPath).toMatch(new RegExp(`^listings/${LISTING_ID}/verification/`))
  })

  it('keeps the claim path unchanged, so in-flight claim uploads still resolve', async () => {
    h.state.listing = null // a claim id names no listing row
    await POST(req({ file: file(), bucket: 'verification-docs', entity_id: LISTING_ID }))
    expect(h.calls.uploadPath).toMatch(new RegExp(`^claims/${LISTING_ID}/`))
  })

  it('gives two uploads of the same file distinct paths', async () => {
    await POST(listingMedia())
    const first = h.calls.uploadPath
    await POST(listingMedia())
    expect(h.calls.uploadPath).not.toBe(first)
  })
})

describe('ownership', () => {
  it('refuses listing media for a listing owned by someone else', async () => {
    h.state.listing = { id: LISTING_ID, owner_user_id: OTHER_ID, tier: 'premium' }
    const res = await POST(listingMedia())
    expect(res.status).toBe(403)
    expect((await body(res)).code).toBe('FORBIDDEN')
    expect(h.calls.uploadBucket).toBeNull()
  })

  it('allows listing media before the listing row exists — the add-business case', async () => {
    // The old add-business form uploaded against a client-generated id and
    // created the listing with that id afterwards. A missing row is allowed.
    h.state.listing = null
    const res = await POST(listingMedia())
    expect(res.status).toBe(201)
  })

  it('refuses listing media for a page that exists but is hidden from the uploader', async () => {
    // Someone else's draft or a deleted page: the uploader can't see the row,
    // but it exists, so this is not the add-business case.
    h.state.listing = null
    h.state.hiddenListing = { id: LISTING_ID }
    const res = await POST(listingMedia())
    expect(res.status).toBe(403)
    expect((await body(res)).code).toBe('FORBIDDEN')
    expect(h.calls.uploadBucket).toBeNull()
  })

  it('refuses a verification document when the listing does not exist', async () => {
    // Unlike listing media, there is no pre-creation case: the flow is only
    // reachable from a claimed listing's dashboard.
    h.state.listing = null
    const res = await POST(verificationDoc())
    expect(res.status).toBe(403)
    expect(h.calls.uploadBucket).toBeNull()
  })

  it('refuses a verification document for a listing owned by someone else', async () => {
    h.state.listing = { id: LISTING_ID, owner_user_id: OTHER_ID, tier: 'premium' }
    const res = await POST(verificationDoc())
    expect(res.status).toBe(403)
    expect(h.calls.uploadBucket).toBeNull()
  })
})

describe('the plan photo limit', () => {
  it('refuses a gallery upload once the tier limit is reached', async () => {
    h.state.listing = { id: LISTING_ID, owner_user_id: USER_ID, tier: 'free' } // 3 photos
    h.state.photoCount = 3
    const res = await POST(listingMedia())
    expect(res.status).toBe(400)
    expect((await body(res)).code).toBe('PLAN_LIMIT')
    expect(h.calls.uploadBucket).toBeNull()
  })

  it('does not apply the gallery limit to a logo', async () => {
    h.state.listing = { id: LISTING_ID, owner_user_id: USER_ID, tier: 'free' }
    h.state.photoCount = 5
    const res = await POST(listingMedia({ media_role: 'logo' }))
    expect(res.status).toBe(201)
  })

  // Ticket 119. Before the listing row exists (add-business), the listing will
  // start on Free, so the Free limit applies to the photos uploaded there.
  it('applies the Free limit before the listing exists', async () => {
    h.state.listing = null
    h.state.photoCount = 0
    expect((await POST(listingMedia())).status).toBe(201)

    h.state.photoCount = 3
    const res = await POST(listingMedia())
    expect(res.status).toBe(400)
    expect((await body(res)).code).toBe('PLAN_LIMIT')
  })
})

describe('the media_attachments row', () => {
  it('appends after the highest existing display_order', async () => {
    h.state.photoCount = 3
    await POST(listingMedia())
    expect(h.calls.inserted).toMatchObject({ display_order: 3, entity_id: LISTING_ID })
  })

  it('starts an empty gallery at zero', async () => {
    await POST(listingMedia())
    expect(h.calls.inserted).toMatchObject({ display_order: 0 })
  })

  it('records the mapped content-type, not the client string', async () => {
    await POST(listingMedia({ file: file('image/png', 'a.png') }))
    expect(h.calls.inserted).toMatchObject({ file_type: 'image/png', uploaded_by: USER_ID })
  })

  it('writes no row for a logo, a cover, or a verification document', async () => {
    await POST(listingMedia({ media_role: 'cover' }))
    expect(h.calls.inserted).toBeNull()
    await POST(verificationDoc())
    expect(h.calls.inserted).toBeNull()
  })

  it('removes the uploaded object when the row insert fails', async () => {
    // Otherwise the object is in the bucket with nothing pointing at it —
    // invisible, permanent, and it grows on every retry.
    h.state.insertError = { message: 'constraint violation' }
    const res = await POST(listingMedia())
    expect(res.status).toBe(500)
    expect(h.calls.removed).toEqual([{ bucket: 'listing-media', paths: [h.calls.uploadPath] }])
  })
})

describe('failures and the response shape', () => {
  it('reports a storage failure rather than claiming success', async () => {
    h.state.uploadError = { message: 'Bucket not found' }
    const res = await POST(listingMedia())
    expect(res.status).toBe(500)
    expect((await body(res)).code).toBe('UPLOAD_FAILED')
    expect(h.calls.inserted).toBeNull()
  })

  it('returns the path under `data`, which is what every caller reads', async () => {
    // VerificationUploadForm read `{ path }` off the top level against an
    // endpoint that returned `{ data: { path } }`, so every document reached
    // the server action as an empty string and submission was unreachable.
    const res = await POST(verificationDoc())
    const json = await body(res)
    expect(json.data?.path).toBe(h.calls.uploadPath)
    expect(json.data?.path).toEqual(expect.any(String))
  })

  it('returns the media id alongside the path for a gallery upload', async () => {
    const json = await body(await POST(listingMedia()))
    expect(json.data).toMatchObject({ path: expect.any(String), mediaId: 'media-1' })
  })

  it('pairs a machine-readable code with every human-readable error', async () => {
    const json = await body(await POST(listingMedia({ bucket: 'nope' })))
    expect(json.error).toEqual(expect.any(String))
    expect(json.code).toEqual(expect.any(String))
  })
})

// =============================================================================
// Real Photos Rule (ticket 300)
// =============================================================================
// Gallery photos show what a customer is buying, so they must be real; flyers
// and ads may use AI. The check reads the file as sent, before re-encoding.

const AI_JPEG = new Uint8Array(
  await sharp({ create: { width: 800, height: 800, channels: 3, background: '#c9a227' } })
    .withExif({ IFD0: { Software: 'Adobe Firefly' } })
    .jpeg()
    .toBuffer()
)
const aiFile = () => new File([AI_JPEG], 'flyer.jpg', { type: 'image/jpeg' })

describe('Real Photos Rule (ticket 300)', () => {
  it('refuses a gallery upload without the real-photos tick', async () => {
    const res = await POST(listingMedia({ confirm_real: '0' }))
    expect(res.status).toBe(400)
    expect((await body(res)).code).toBe('CONFIRM_REAL_REQUIRED')
    expect(h.calls.uploadPath).toBeNull()
  })

  it('does not ask for the tick on a logo, cover, post or team photo', async () => {
    for (const media_role of ['logo', 'cover', 'post', 'team']) {
      const res = await POST(listingMedia({ media_role, confirm_real: '0' }))
      expect(res.status).toBe(201)
    }
  })

  it('stops an AI-made gallery image and asks whether it is a flyer or ad', async () => {
    const res = await POST(listingMedia({ file: aiFile() }))
    expect(res.status).toBe(422)
    expect((await body(res)).code).toBe('AI_IMAGE_NEEDS_PURPOSE')
    expect(h.calls.uploadPath).toBeNull()
    expect(h.calls.inserted).toBeNull()
  })

  it('takes the browser hint when compression has already dropped the metadata', async () => {
    const res = await POST(listingMedia({ ai_hint: '1' }))
    expect(res.status).toBe(422)
    expect((await body(res)).code).toBe('AI_IMAGE_NEEDS_PURPOSE')
  })

  it('saves an AI-made flyer under Flyers & Ads, tagged ai_made', async () => {
    const res = await POST(listingMedia({ file: aiFile(), photo_purpose: 'promo' }))
    expect(res.status).toBe(201)
    expect(h.calls.inserted).toMatchObject({ album: 'Flyers & Ads', ai_made: true })
  })

  it('files a flyer the check did not flag under Flyers & Ads, without the tag', async () => {
    const res = await POST(listingMedia({ photo_purpose: 'promo', confirm_real: '0' }))
    expect(res.status).toBe(201)
    expect(h.calls.inserted).toMatchObject({ album: 'Flyers & Ads' })
    expect(h.calls.inserted).not.toHaveProperty('ai_made')
  })

  it('leaves ai_made and album off an ordinary photo, so older databases still take it', async () => {
    await POST(listingMedia())
    expect(h.calls.inserted).not.toHaveProperty('ai_made')
    expect(h.calls.inserted).not.toHaveProperty('album')
  })

  it('blocks an AI-made team photo, with no flyer option', async () => {
    for (const extra of [{}, { photo_purpose: 'promo' }] as Record<string, string>[]) {
      const res = await POST(listingMedia({ file: aiFile(), media_role: 'team', ...extra }))
      expect(res.status).toBe(422)
      expect((await body(res)).code).toBe('AI_IMAGE_NOT_ALLOWED')
    }
    expect(h.calls.uploadPath).toBeNull()
  })

  it('lets AI art through as a cover, logo or post', async () => {
    for (const media_role of ['cover', 'logo', 'post']) {
      const res = await POST(listingMedia({ file: aiFile(), media_role }))
      expect(res.status).toBe(201)
    }
  })

  it('still strips the metadata it read from what is stored', async () => {
    await POST(listingMedia({ file: aiFile(), photo_purpose: 'promo' }))
    expect((await sharp(h.calls.uploadedBytes!).metadata()).exif).toBeUndefined()
  })
})

// =============================================================================
// Photo size (ticket 311)
// =============================================================================
// Warn, still allow: the dashboard warns about a soft photo. Only a truly tiny
// gallery, cover or logo image is refused, read from the re-encoded image.

async function sized(width: number, height: number, type: 'image/jpeg' | 'image/png' = 'image/jpeg') {
  const img = sharp({ create: { width, height, channels: 3, background: '#c9a227' } })
  const bytes = type === 'image/png' ? await img.png().toBuffer() : await img.jpeg().toBuffer()
  return new File([new Uint8Array(bytes)], type === 'image/png' ? 'p.png' : 'p.jpg', { type })
}

describe('photo size (ticket 311)', () => {
  it('refuses a tiny gallery photo with IMAGE_TOO_SMALL and the tip, and stores nothing', async () => {
    const res = await POST(listingMedia({ file: await sized(500, 300) }))
    expect(res.status).toBe(422)
    const json = await body(res)
    expect(json.code).toBe('IMAGE_TOO_SMALL')
    expect(json.error).toBe(
      'This photo is only 500 × 300 pixels. Choose one at least 600 pixels on its longest side. 1920 pixels wide or larger looks best.'
    )
    expect(h.calls.uploadPath).toBeNull()
    expect(h.calls.inserted).toBeNull()
  })

  it('takes a soft gallery photo (warn, still allow) and saves its width and height', async () => {
    const res = await POST(listingMedia({ file: await sized(900, 600) }))
    expect(res.status).toBe(201)
    expect(h.calls.inserted).toMatchObject({ width: 900, height: 600 })
  })

  it('saves the stored size, not the original, for a photo past the stored edge', async () => {
    const res = await POST(listingMedia({ file: await sized(3000, 1500) }))
    expect(res.status).toBe(201)
    expect(h.calls.inserted).toMatchObject({ width: 2400, height: 1200 })
  })

  it('refuses a logo under 150px on its short side, and takes a soft or off-square one', async () => {
    const tinyLogo = await POST(listingMedia({ file: await sized(400, 120, 'image/png'), media_role: 'logo' }))
    expect(tinyLogo.status).toBe(422)
    expect((await body(tinyLogo)).code).toBe('IMAGE_TOO_SMALL')

    expect((await POST(listingMedia({ file: await sized(200, 200, 'image/png'), media_role: 'logo' }))).status).toBe(201)
    expect((await POST(listingMedia({ file: await sized(600, 300, 'image/png'), media_role: 'logo' }))).status).toBe(201)
  })

  it('refuses a banner under 600px on its long side', async () => {
    const res = await POST(listingMedia({ file: await sized(500, 250), media_role: 'cover' }))
    expect(res.status).toBe(422)
    expect((await body(res)).code).toBe('IMAGE_TOO_SMALL')
    expect(h.calls.uploadPath).toBeNull()
  })

  it('leaves post and team photos as they were', async () => {
    for (const media_role of ['post', 'team']) {
      const res = await POST(listingMedia({ file: await sized(100, 100), media_role }))
      expect(res.status).toBe(201)
    }
  })
})
