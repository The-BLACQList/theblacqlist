// =============================================================================
// Email sign-in link (ticket 376, friction review D1)
// =============================================================================
// Pins:
//   1. Existing accounts only, with Turnstile, and `next` carried in the link.
//   2. An unknown email looks exactly like a known one ("Check Your Inbox").
//   3. Rate limit and captcha show a message; anything else is reported.
//   4. The link lands where a password sign-in would, through both the PKCE
//      callback and the token_hash interstitial.
// =============================================================================

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  SIGN_IN_LINK_SEND_FAILED,
  mapSignInLinkError,
  signInLinkRedirect,
} from '@/lib/auth/sign-in-link'
import { AUTH_RATE_LIMITED_ERROR } from '@/lib/auth/sign-up-errors'
import { TURNSTILE_ERROR, TURNSTILE_TOKEN_FIELD } from '@/lib/security/turnstile'

const h = vi.hoisted(() => ({
  result: { data: {}, error: null as { message: string; code?: string; status?: number } | null },
  calls: [] as { email: string; options: Record<string, unknown> }[],
  captured: [] as { message: string; tags: Record<string, unknown> }[],
}))

vi.mock('@sentry/nextjs', () => ({
  captureException: (err: Error, ctx?: { tags?: Record<string, unknown> }) => {
    h.captured.push({ message: err.message, tags: ctx?.tags ?? {} })
  },
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      signInWithOtp: async ({ email, options }: { email: string; options: Record<string, unknown> }) => {
        h.calls.push({ email, options })
        return h.result
      },
    },
  }),
}))

vi.mock('@/lib/env', () => ({
  getAppUrl: () => 'https://example.test',
  IS_PRODUCTION: false,
}))

import { sendSignInLinkAction } from '@/lib/actions/auth/sendSignInLink'

const source = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

function form(fields: Record<string, string>): FormData {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}

beforeEach(() => {
  h.result = { data: {}, error: null }
  h.calls = []
  h.captured = []
})

describe('signInLinkRedirect', () => {
  it('always marks the flow, so the callback and the template both work', () => {
    expect(signInLinkRedirect('https://example.test', null)).toBe(
      'https://example.test/auth/callback?flow=sign_in'
    )
  })

  it('keeps a safe next, query and all', () => {
    const url = new URL(signInLinkRedirect('https://example.test', '/discover?q=coffee#map'))
    expect(url.pathname).toBe('/auth/callback')
    expect(url.searchParams.get('flow')).toBe('sign_in')
    expect(url.searchParams.get('next')).toBe('/discover?q=coffee#map')
  })

  it('drops an unsafe next', () => {
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example']) {
      expect(signInLinkRedirect('https://example.test', bad)).toBe(
        'https://example.test/auth/callback?flow=sign_in'
      )
    }
  })
})

describe('mapSignInLinkError', () => {
  it('stays silent for an email with no account', () => {
    expect(mapSignInLinkError({ message: 'Signups not allowed for otp', code: 'otp_disabled' })).toEqual({
      silent: true,
    })
    expect(mapSignInLinkError({ message: 'Signups not allowed for otp' })).toEqual({ silent: true })
    expect(mapSignInLinkError({ message: 'x', code: 'user_banned' })).toEqual({ silent: true })
  })

  it('maps captcha, rate limit and a bad address to copy', () => {
    expect(mapSignInLinkError({ message: 'captcha protection: request disallowed' })).toEqual({
      silent: false,
      copy: { error: TURNSTILE_ERROR, field: 'general' },
      report: false,
    })
    expect(
      mapSignInLinkError({ message: 'x', code: 'over_email_send_rate_limit', status: 429 })
    ).toEqual({ silent: false, copy: { error: AUTH_RATE_LIMITED_ERROR, field: 'general' }, report: false })
    const bad = mapSignInLinkError({ message: 'x', code: 'email_address_invalid' })
    expect(bad.silent === false && bad.copy.field).toBe('email')
  })

  it('reports anything it does not recognise', () => {
    expect(mapSignInLinkError({ message: 'Error sending magic link email', status: 500 })).toEqual({
      silent: false,
      copy: SIGN_IN_LINK_SEND_FAILED,
      report: true,
    })
  })
})

describe('sendSignInLinkAction', () => {
  it('asks for an email first', async () => {
    expect(await sendSignInLinkAction(null, form({ email: '  ' }))).toEqual({
      error: 'Email is required.',
      field: 'email',
    })
    expect(h.calls).toHaveLength(0)
  })

  it('sends to existing accounts only, with the captcha and next', async () => {
    const state = await sendSignInLinkAction(
      null,
      form({ email: ' a@example.test ', next: '/account/saved', [TURNSTILE_TOKEN_FIELD]: 'tok' })
    )
    expect(state).toEqual({ success: true, email: 'a@example.test' })
    expect(h.calls).toEqual([
      {
        email: 'a@example.test',
        options: {
          shouldCreateUser: false,
          emailRedirectTo: 'https://example.test/auth/callback?flow=sign_in&next=%2Faccount%2Fsaved',
          captchaToken: 'tok',
        },
      },
    ])
  })

  it('answers an unknown email the same as a known one', async () => {
    h.result = { data: {}, error: { message: 'Signups not allowed for otp', code: 'otp_disabled', status: 422 } }
    expect(await sendSignInLinkAction(null, form({ email: 'nobody@example.test' }))).toEqual({
      success: true,
      email: 'nobody@example.test',
    })
    expect(h.captured).toHaveLength(0)
  })

  it('shows the rate limit and does not report it', async () => {
    h.result = { data: {}, error: { message: 'x', code: 'over_email_send_rate_limit', status: 429 } }
    expect(await sendSignInLinkAction(null, form({ email: 'a@example.test' }))).toEqual({
      error: AUTH_RATE_LIMITED_ERROR,
      field: 'general',
    })
    expect(h.captured).toHaveLength(0)
  })

  it('reports an unknown failure to Sentry without the email', async () => {
    h.result = { data: {}, error: { message: 'Error sending magic link email', status: 500 } }
    expect(await sendSignInLinkAction(null, form({ email: 'a@example.test' }))).toEqual(
      SIGN_IN_LINK_SEND_FAILED
    )
    expect(h.captured).toHaveLength(1)
    expect(h.captured[0]?.tags.auth_action).toBe('sign_in_link')
    expect(JSON.stringify(h.captured[0])).not.toContain('a@example.test')
  })
})

describe('wiring', () => {
  it('sign-in offers the link and keeps next', () => {
    const src = source('app/(auth)/sign-in/page.tsx')
    expect(src).toContain('Email Me a Sign-In Link')
    expect(src).toContain('`/sign-in/link?next=${encodeURIComponent(next)}`')
    expect(src).toContain('SIGN_IN_LINK_EXPIRED')
  })

  it('the link page passes next and carries the Turnstile widget', () => {
    const src = source('app/(auth)/sign-in/link/page.tsx')
    expect(src).toContain('sendSignInLinkAction')
    expect(src).toContain('<input type="hidden" name="next" value={next} />')
    expect(src).toContain('<TurnstileWidget')
  })

  it('the PKCE callback sends a sign-in link where a password sign-in would', () => {
    const src = source('app/auth/callback/route.ts')
    expect(src).toContain("searchParams.get('flow') === SIGN_IN_LINK_FLOW")
    expect(src).toContain('postSignInDestination(next, data.user, ownsPages)')
    // token_hash links still go to the interstitial first, untouched.
    expect(src.indexOf("searchParams.has('token_hash')")).toBeLessThan(
      src.indexOf('exchangeCodeForSession')
    )
  })

  it('the interstitial verifies magiclink and lands like a password sign-in', () => {
    const otp = source('lib/actions/auth/confirmOtp.ts')
    expect(otp).toContain("if (type === 'magiclink')")
    expect(otp).toContain('redirect(postSignInDestination(nextRaw, data.user, ownsPages))')
    const page = source('app/auth/confirm/page.tsx')
    expect(page).toContain('Sign In to The BLACQList')
  })

  it('a signed-in visitor skips the link page like the other auth pages', () => {
    expect(source('proxy.ts')).toContain("'/sign-in/link'")
  })

  it('user-facing copy on the link page carries no em dashes', () => {
    const withoutComments = source('app/(auth)/sign-in/link/page.tsx')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
    expect(withoutComments).not.toContain('—')
  })
})
