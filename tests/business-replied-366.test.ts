// =============================================================================
// Ticket 366: A Business Replied.
//   * nothing without the switch; the read comes first and is cheap
//   * one email a conversation a day: the ref is the customer's local date
//   * the claim (switch, cap, once) comes before the send; held sends nothing
//   * no postal address, listing or email address: nothing is claimed
//   * the email: business name, a tagged link to the thread, no message body
//   * the hook: owner replies only, after the response, behind the flag
// The gates themselves (switch, cap, claim once) are in tests/notify-361.test.ts.
// =============================================================================

import { readFileSync } from 'node:fs'
import { render } from '@react-email/components'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type Answer, type FakeQuery } from './helpers/fakeService'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(), createServiceClient: vi.fn() }))
vi.mock('@/lib/notify/send', () => ({ claimSend: vi.fn() }))

import { notifyBusinessReplied, repliedRef } from '@/lib/notify/businessReplied'
import { claimSend } from '@/lib/notify/send'

const CUSTOMER = '00000000-0000-4000-8000-000000000001'
const LISTING = '00000000-0000-4000-8000-000000000002'
const CONV = '00000000-0000-4000-8000-000000000003'
// 03:30 UTC on Fri 18 Dec is still Thu 17 Dec in New York.
const LATE_THU_NY = new Date('2026-12-18T03:30:00Z')

function world(pref: Answer = { data: { business_replied: true, timezone: 'America/New_York' } }) {
  return fakeService({
    answer: (q: FakeQuery): Answer | undefined => {
      if (q.table === 'notification_prefs') return pref
      if (q.table === 'listings') return { data: { name: 'Sweet Auburn Bakery' } }
      return undefined
    },
  })
}

const args = { conversationId: CONV, listingId: LISTING, customerUserId: CUSTOMER, now: LATE_THU_NY }

beforeEach(() => {
  vi.stubEnv('FEATURE_HABITS', 'true')
  vi.stubEnv('EMAIL_PREFS_SECRET', 'x'.repeat(40))
  vi.stubEnv('SENDER_POSTAL_ADDRESS', '123 Sample St, Atlanta, GA 30303')
  vi.mocked(claimSend).mockReset()
  vi.mocked(claimSend).mockResolvedValue('claimed')
})
afterEach(() => vi.unstubAllEnvs())

describe('notifyBusinessReplied', () => {
  it('sends one email, claimed first, with a ref for the local day', async () => {
    const f = world()
    const send = vi.fn(async () => {})
    const result = await notifyBusinessReplied(f.client as never, args, {
      send,
      emailOf: async () => 'a@resend.dev',
    })
    expect(result).toBe('claimed')
    expect(vi.mocked(claimSend).mock.calls[0]![1]).toMatchObject({
      userId: CUSTOMER,
      kind: 'business_replied',
      ref: `conv:${CONV}:2026-12-17`,
    })
    expect(send).toHaveBeenCalledTimes(1)
    const mail = (send.mock.calls[0] as unknown as [Record<string, unknown>])[0]
    expect(mail.to).toBe('a@resend.dev')
    expect(mail.subject).toBe('Sweet Auburn Bakery Replied to Your Message')
    expect(Object.keys(mail.headers as object)).toEqual(
      expect.arrayContaining(['List-Unsubscribe', 'List-Unsubscribe-Post'])
    )
    const html = await render(mail.react as never)
    const to = encodeURIComponent(`/account/messages/${CONV}?utm_source=email&utm_medium=habit&utm_campaign=business_replied`)
    expect(html).toContain(`/api/email/go?to=${to}&amp;k=business_replied`)
    expect(html).toContain('A Business Replied')
    expect(html).toContain('123 Sample St')
  })

  it('stops at the switch before any other read', async () => {
    for (const pref of [{ data: null }, { data: { business_replied: false, timezone: null } }]) {
      const f = world(pref)
      const send = vi.fn()
      expect(await notifyBusinessReplied(f.client as never, args, { send, emailOf: async () => 'a@resend.dev' })).toBe('off')
      expect(f.queries.map((q) => q.table)).toEqual(['notification_prefs'])
      expect(send).not.toHaveBeenCalled()
    }
    const broken = world({ error: { code: 'XX' } })
    expect(await notifyBusinessReplied(broken.client as never, args, { send: vi.fn() })).toBe('error')
  })

  it('claims nothing without a postal address or an email address', async () => {
    vi.stubEnv('SENDER_POSTAL_ADDRESS', '')
    expect(await notifyBusinessReplied(world().client as never, args, { send: vi.fn() })).toBe('no_postal')
    vi.stubEnv('SENDER_POSTAL_ADDRESS', '123 Sample St')
    expect(await notifyBusinessReplied(world().client as never, args, { send: vi.fn(), emailOf: async () => null })).toBe(
      'no_email'
    )
    expect(claimSend).not.toHaveBeenCalled()
  })

  it('sends nothing when the claim is held: capped, sent today, or off', async () => {
    for (const held of ['capped', 'already_sent', 'flag_off'] as const) {
      vi.mocked(claimSend).mockResolvedValueOnce(held)
      const send = vi.fn()
      expect(await notifyBusinessReplied(world().client as never, args, { send, emailOf: async () => 'a@resend.dev' })).toBe(
        held
      )
      expect(send).not.toHaveBeenCalled()
    }
  })

  it('the ref changes with the local day, not the UTC day', () => {
    expect(repliedRef(CONV, '2026-12-17')).toBe(`conv:${CONV}:2026-12-17`)
  })
})

describe('the hook in sendMessageAction', () => {
  const src = readFileSync('lib/actions/messaging/sendMessage.ts', 'utf8')

  it('runs for owner replies only, behind the habits flag, after the response', () => {
    expect(src).toMatch(/role === 'owner' && isFeatureEnabled\('habits'\)/)
    expect(src).toMatch(/after\(async \(\) => \{[\s\S]*notifyBusinessReplied\(service, \{ conversationId, listingId, customerUserId \}\)/)
    // The send comes after the message is saved, never before.
    expect(src.indexOf('notifyBusinessReplied(service')).toBeGreaterThan(src.indexOf('appendMessage(service'))
  })
})
