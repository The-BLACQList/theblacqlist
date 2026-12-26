// Ticket 478: the email to a page owner when a reviewer's update goes live.
// Same rules and look as the new-review email (377); wording from the board.

import { render } from '@react-email/components'
import type { ReactElement } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeDb, type Row } from './helpers/fakeDb'

const h = vi.hoisted(() => ({
  sendEmail: vi.fn(async (_: { to: string; subject: string; react: ReactElement }) => ({ ok: true })),
  standing: null as string | null,
}))
vi.mock('@/lib/email/resend', () => ({ sendEmail: h.sendEmail }))
vi.mock('@/lib/account/standing', () => ({ standingFor: async () => h.standing }))

import { sendReviewUpdateEmail } from '@/lib/email/reviewNotices'

type Over = { update?: Row; review?: Row; listing?: Row; email?: string | null }

async function send({ update, review, listing, email = 'owner@example.com' }: Over = {}) {
  const db = fakeDb({
    profiles: [{ id: 'member', display_name: 'Jasmine Reed' }],
    review_updates: [
      {
        id: 'u1',
        body: 'They added outdoor seating.',
        status: 'published',
        reviews: {
          status: 'published',
          rating: 4,
          created_at: '2026-09-02T12:00:00.000Z',
          reviewer_user_id: 'member',
          listings: {
            id: 'l1',
            name: "Mama's Kitchen",
            slug: 'mamas-kitchen',
            entity_type: 'business',
            owner_user_id: 'owner',
            tier: 'starter',
            deleted_at: null,
            cities: { slug: 'atlanta' },
            ...listing,
          },
          ...review,
        },
        ...update,
      },
    ],
  })
  const client = {
    ...(db.client as object),
    auth: { admin: { getUserById: async () => ({ data: { user: email ? { email } : null } }) } },
  }
  await sendReviewUpdateEmail(client as never, { updateId: 'u1' })
}

const sent = () => h.sendEmail.mock.calls[0]![0]
const text = async () =>
  (await render(sent().react))
    .replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ')

beforeEach(() => {
  h.sendEmail.mockClear()
  h.standing = null
})

describe('the review-update email', () => {
  it('says who, the first review, the update, and that a reply is open', async () => {
    await send()
    expect(sent()).toMatchObject({
      to: 'owner@example.com',
      subject: "New Update on a Review of Mama's Kitchen",
    })
    const t = await text()
    for (const words of [
      'A Review Update',
      'Jasmine R. Updated Their Review',
      "Their first review of Mama's Kitchen was 4 out of 5, on Sep 2, 2026. The stars stay the same.",
      'They added outdoor seating.',
      'Read the Update',
      'You can reply to this update on your page, even if you replied to the first review.',
      "You get this email because you manage Mama's Kitchen on The BLACQList.",
    ]) {
      expect(t).toContain(words)
    }
    expect(t).not.toContain('Reed')
    expect(await render(sent().react)).toContain('mamas-kitchen#reviews-heading')
  })

  it('tells a Free owner that replying comes with Starter', async () => {
    await send({ listing: { tier: 'free' } })
    const t = await text()
    expect(t).toContain('Starter')
    expect(t).not.toContain('You can reply to this update')
  })

  it.each<[string, Over]>([
    ['the update isn’t live', { update: { status: 'intake' } }],
    ['the first review came down', { review: { status: 'rejected' } }],
    ['the page is unclaimed', { listing: { owner_user_id: null } }],
    ['the page is deleted', { listing: { deleted_at: '2026-12-01T00:00:00Z' } }],
    ['the owner wrote the review', { review: { reviewer_user_id: 'owner' } }],
    ['the owner has no email', { email: null }],
  ])('sends nothing when %s', async (_name, over) => {
    await send(over)
    expect(h.sendEmail).not.toHaveBeenCalled()
  })

  it('sends nothing to a restricted owner, and a failed send never throws', async () => {
    h.standing = 'restricted'
    await send()
    expect(h.sendEmail).not.toHaveBeenCalled()
    h.standing = null
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    h.sendEmail.mockRejectedValueOnce(new Error('owner@example.com bounced'))
    await send()
    expect(JSON.stringify(log.mock.calls)).not.toContain('owner@example.com')
    log.mockRestore()
  })
})
