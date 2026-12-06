// =============================================================================
// Ticket 300: Real Photos Rule. Report This Photo, the admin's Remove Photo,
// the AI-Made tag, the flyer question and Find a Creative.
// The upload route and the AI check have their own files
// (upload-route.test.ts, media-provenance.test.ts, media-import-remote-image.test.ts).
// =============================================================================

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Op = [string, ...unknown[]]
interface Query {
  table: string
  ops: Op[]
}
type Responder = (q: Query, kind: 'single' | 'list') => { data: unknown; error: unknown }

/** A Supabase stand-in: records every chained call, answers from `respond`. */
function fakeDb(respond: Responder) {
  const queries: Query[] = []
  const removed: string[][] = []
  const client = {
    from(table: string) {
      const q: Query = { table, ops: [] }
      queries.push(q)
      const b: unknown = new Proxy(
        {},
        {
          get(_t, prop: string) {
            if (prop === 'then') {
              return (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
                Promise.resolve(respond(q, 'list')).then(res, rej)
            }
            if (prop === 'maybeSingle') return () => Promise.resolve(respond(q, 'single'))
            return (...args: unknown[]) => {
              q.ops.push([prop, ...args])
              return b
            }
          },
        }
      )
      return b
    },
    storage: {
      from: () => ({
        remove: async (paths: string[]) => {
          removed.push(paths)
          return { data: null, error: null }
        },
      }),
    },
    auth: { getUser: async () => ({ data: { user: h.user } }) },
  }
  const has = (q: Query, op: string) => q.ops.some((o) => o[0] === op)
  const arg = (q: Query, op: string) => q.ops.find((o) => o[0] === op)?.[1]
  return { client, queries, removed, has, arg }
}

const h = vi.hoisted(() => ({
  user: null as { id: string } | null,
  userClient: null as unknown,
  serviceClient: null as unknown,
  rateOk: true,
  getAdminSession: vi.fn(),
  writeAuditLog: vi.fn(async () => {}),
  revalidatePath: vi.fn(),
  revalidateOwnerEditors: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => h.userClient,
  createServiceClient: () => h.serviceClient,
}))
vi.mock('@/lib/security/rate-limit', () => ({ checkRateLimit: async () => h.rateOk }))
vi.mock('@/lib/admin/guard', () => ({
  getAdminSession: h.getAdminSession,
  writeAuditLog: h.writeAuditLog,
}))
vi.mock('next/cache', () => ({ revalidatePath: h.revalidatePath }))
vi.mock('@/lib/dashboard/revalidateEditors', () => ({ revalidateOwnerEditors: h.revalidateOwnerEditors }))

import { reportPhotoAction } from '@/lib/actions/media/reportPhoto'
import { removeReportedPhotoAction } from '@/lib/actions/admin/removeReportedPhoto'
import { AiPurposeQuestion } from '@/components/dashboard/MediaGrid'
import { FindACreative, creativeHref } from '@/components/dashboard/FindACreative'
import { EntityMediaGallery } from '@/components/entity-page/EntityMediaGallery'
import { photoReportReasonLabel } from '@/lib/media/realPhotos'
import type { EntityPageData, GalleryImage } from '@/types'

const LISTING = '11111111-1111-4111-8111-111111111111'
const MEDIA = '22222222-2222-4222-8222-222222222222'
const noop = () => {}

beforeEach(() => {
  vi.clearAllMocks()
  h.user = { id: 'visitor-1' }
  h.rateOk = true
  h.getAdminSession.mockResolvedValue({ user: { id: 'admin-1' } })
})

// ── Report This Photo ────────────────────────────────────────────────────────

describe('reportPhotoAction', () => {
  function setup(opts: { published?: boolean; media?: boolean; open?: boolean; insertError?: boolean } = {}) {
    const { published = true, media = true, open = false, insertError = false } = opts
    const user = fakeDb((q) =>
      q.table === 'listings' ? { data: published ? { id: LISTING } : null, error: null } : { data: null, error: null }
    )
    const service = fakeDb((q, kind) => {
      if (q.table === 'media_attachments') return { data: media ? { id: MEDIA } : null, error: null }
      if (q.table === 'moderation_queue' && kind === 'list' && !q.ops.some((o) => o[0] === 'insert')) {
        return { data: open ? [{ id: 'q-old' }] : [], error: null }
      }
      return { data: null, error: insertError ? { message: 'no' } : null }
    })
    h.userClient = user.client
    h.serviceClient = service.client
    const inserts = () =>
      service.queries.filter((q) => service.has(q, 'insert')).map((q) => service.arg(q, 'insert'))
    return { service, inserts }
  }
  const input = { listingId: LISTING, mediaId: MEDIA, reason: 'not_real', note: '  Looks like a render  ' }

  it('asks a signed-out visitor to sign in, and writes nothing', async () => {
    const { inserts } = setup()
    h.user = null
    expect(await reportPhotoAction(input)).toEqual({ ok: false, error: 'Sign in to report a photo.', signIn: true })
    expect(inserts()).toEqual([])
  })

  it('files a photo_report with the photo, the reason and the note', async () => {
    const { inserts } = setup()
    expect(await reportPhotoAction(input)).toEqual({ ok: true })
    expect(inserts()).toEqual([
      {
        entity_id: LISTING,
        entity_type: 'listing',
        queue_type: 'photo_report',
        status: 'pending',
        priority: 0,
        details: { media_id: MEDIA, reason: 'not_real', note: 'Looks like a render' },
        submitted_by: 'visitor-1',
      },
    ])
  })

  it('puts an offensive photo near the top of the queue', async () => {
    const { inserts } = setup()
    await reportPhotoAction({ ...input, reason: 'offensive', note: '' })
    expect(inserts()[0]).toMatchObject({ priority: 1, details: { reason: 'offensive', note: null } })
  })

  it('needs a known reason, real ids and a short note', async () => {
    const { inserts } = setup()
    for (const bad of [
      { ...input, reason: 'ugly' },
      { ...input, mediaId: 'nope' },
      { ...input, note: 'x'.repeat(501) },
    ]) {
      expect((await reportPhotoAction(bad)).ok).toBe(false)
    }
    expect(inserts()).toEqual([])
  })

  it('refuses a photo that is not on a live page', async () => {
    for (const opts of [{ published: false }, { media: false }]) {
      const { inserts } = setup(opts)
      expect(await reportPhotoAction(input)).toMatchObject({ ok: false, error: 'That photo could not be found.' })
      expect(inserts()).toEqual([])
    }
  })

  it('files one open report per person per photo', async () => {
    const { inserts } = setup({ open: true })
    expect(await reportPhotoAction(input)).toEqual({ ok: true })
    expect(inserts()).toEqual([])
  })

  it('stops at the per-account limit, and owns up to a failed write', async () => {
    h.rateOk = false
    setup()
    expect((await reportPhotoAction(input)).ok).toBe(false)
    h.rateOk = true
    setup({ insertError: true })
    expect(await reportPhotoAction(input)).toMatchObject({ ok: false, error: expect.stringContaining('could not send') })
  })
})

// ── Remove Photo ─────────────────────────────────────────────────────────────

describe('removeReportedPhotoAction', () => {
  function form(queueId = 'q-1'): FormData {
    const fd = new FormData()
    fd.set('queue_id', queueId)
    return fd
  }
  function setup(opts: { media?: boolean; cover?: boolean; report?: boolean } = {}) {
    const { media = true, cover = false, report = true } = opts
    const db = fakeDb((q) => {
      const writing = q.ops.some((o) => o[0] === 'update' || o[0] === 'delete')
      if (writing) return { data: null, error: null }
      if (q.table === 'moderation_queue') {
        return {
          data: report
            ? { id: 'q-1', status: 'pending', queue_type: 'photo_report', entity_id: LISTING, details: { media_id: MEDIA } }
            : null,
          error: null,
        }
      }
      if (q.table === 'media_attachments') {
        return { data: media ? { id: MEDIA, file_path: `${LISTING}/a.jpg`, alt_text: 'Cake' } : null, error: null }
      }
      if (q.table === 'listings') {
        return {
          data: {
            id: LISTING,
            slug: 'sweet-spot',
            status: 'published',
            entity_type: 'business',
            cover_image_path: cover ? `${LISTING}/a.jpg` : 'other.jpg',
            cities: { slug: 'atlanta' },
          },
          error: null,
        }
      }
      return { data: null, error: null }
    })
    h.serviceClient = db.client
    return db
  }

  it('refuses anyone who is not an admin', async () => {
    const db = setup()
    h.getAdminSession.mockResolvedValue(null)
    expect(await removeReportedPhotoAction(null, form())).toHaveProperty('error')
    expect(db.queries).toEqual([])
  })

  it('removes the photo, closes every open report on it and logs it', async () => {
    const db = setup()
    expect(await removeReportedPhotoAction(null, form())).toEqual({ success: true })
    const deleted = db.queries.filter((q) => q.table === 'media_attachments' && db.has(q, 'delete'))
    expect(deleted).toHaveLength(1)
    expect(db.removed).toEqual([[`${LISTING}/a.jpg`]])
    const closes = db.queries.filter((q) => q.table === 'moderation_queue' && db.has(q, 'update'))
    expect(closes).toHaveLength(2)
    expect(closes.every((q) => (db.arg(q, 'update') as { status: string }).status === 'resolved')).toBe(true)
    expect(db.queries.some((q) => q.table === 'listings' && db.has(q, 'update'))).toBe(false)
    expect(h.writeAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'remove_reported_photo', targetTable: 'media_attachments', targetId: MEDIA })
    )
    expect(h.revalidatePath).toHaveBeenCalledWith('/admin/reports')
    expect(h.revalidateOwnerEditors).toHaveBeenCalledWith(LISTING)
  })

  it('drops the banner too when the photo was the banner', async () => {
    const db = setup({ cover: true })
    await removeReportedPhotoAction(null, form())
    const coverClear = db.queries.find((q) => q.table === 'listings' && db.has(q, 'update'))
    expect(coverClear && db.arg(coverClear, 'update')).toEqual({ cover_image_path: null })
  })

  it('still closes the report when the owner already deleted the photo', async () => {
    const db = setup({ media: false })
    expect(await removeReportedPhotoAction(null, form())).toEqual({ success: true })
    expect(db.removed).toEqual([])
    expect(h.writeAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ beforeState: expect.objectContaining({ already_gone: true }) })
    )
  })

  it('only acts on an open photo report', async () => {
    const db = setup({ report: false })
    expect(await removeReportedPhotoAction(null, form())).toHaveProperty('error')
    expect(db.queries.some((q) => db.has(q, 'delete'))).toBe(false)
  })
})

// ── What people see ──────────────────────────────────────────────────────────

describe('the dashboard', () => {
  it('asks whether an AI-made image is a flyer or ad, with a way out', () => {
    const html = renderToStaticMarkup(createElement(AiPurposeQuestion, { busy: false, onFlyer: noop, onNo: noop }))
    expect(html).toContain('This Looks AI-Made. Is It a Flyer or Ad?')
    expect(html).toContain('Yes, Flyer or Ad')
    expect(html).toContain('>No<')
    expect(html).toContain('Flyers &amp; Ads')
    expect(html).not.toMatch(/verified/i)
  })

  it('points owners at photographers and designers, in their city when known', () => {
    // Ticket 312 moved photographers to the parent category and added the map point;
    // tests/find-local-creatives-312.test.ts covers the links in full.
    expect(creativeHref('photography-videography', 'atlanta')).toBe(
      '/discover/atlanta?tab=creators&category=photography-videography'
    )
    expect(creativeHref('graphic-design', null)).toBe('/discover?tab=creators&category=graphic-design')
    const html = renderToStaticMarkup(createElement(FindACreative, { citySlug: 'atlanta' }))
    expect(html).toContain('Need Better Photos or Video?')
    expect(html).toContain('/discover/atlanta?tab=creators&amp;category=photography-videography')
    expect(html).toContain('/discover/atlanta?tab=creators&amp;category=graphic-design')
    expect(html).toContain('The BLACQList')
    const soft = renderToStaticMarkup(createElement(FindACreative, { soft: true }))
    expect(soft).toContain('data-find-a-creative="soft"')
    expect(soft).toContain('/discover?tab=creators&amp;category=photography-videography')
  })
})

describe('the public gallery', () => {
  const img = (id: string, extra: Partial<GalleryImage> = {}): GalleryImage => ({
    id,
    src: `/images/example/${id}.webp`,
    alt: id,
    ...extra,
  })
  const entity = (images: GalleryImage[]) =>
    ({ id: LISTING, name: 'Sweet Spot', images, details: { videos: [] }, faqs: [] }) as unknown as EntityPageData

  it('tags a kept flyer "AI-Made" and leaves real photos alone', () => {
    const images = [img('cake'), img('flyer', { aiMade: true, album: 'Flyers & Ads' })]
    const html = renderToStaticMarkup(createElement(EntityMediaGallery, { entity: entity(images), images }))
    expect(html.match(/data-ai-made/g)).toHaveLength(1)
    expect(html).toContain('AI-Made')
  })

  it('names report reasons for the admin', () => {
    expect(photoReportReasonLabel('not_real')).toBe('Not a Real Photo')
    expect(photoReportReasonLabel('not_what_is_sold')).toBe("Doesn't Match What's Sold")
    expect(photoReportReasonLabel('??')).toBe('Other')
  })
})
