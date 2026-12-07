// =============================================================================
// Forgot-password errors (ticket 328)
// =============================================================================
// forgotPasswordAction ignored the result of resetPasswordForEmail and always
// said "Check Your Inbox", so a rate limit, a failed captcha or a broken
// recovery email all looked like success. These tests pin:
//   1. Success, including Supabase's silent success for an unknown email, still
//      lands on "sent" (nobody can find out which emails have accounts).
//   2. Rate limit and captcha show a message the person can act on.
//   3. Anything else shows a send failure and is reported to Sentry.
// =============================================================================

import { describe, it, expect, vi, beforeEach } from 'vitest'

import {
  mapForgotPasswordError,
  FORGOT_PASSWORD_SEND_FAILED,
} from '@/lib/auth/forgot-password-errors'
import { AUTH_RATE_LIMITED_ERROR } from '@/lib/auth/sign-up-errors'
import { TURNSTILE_ERROR } from '@/lib/security/turnstile'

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
      resetPasswordForEmail: async (email: string, options: Record<string, unknown>) => {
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

import { forgotPasswordAction } from '@/lib/actions/auth/forgotPassword'

function form(email: string): FormData {
  const fd = new FormData()
  fd.set('email', email)
  return fd
}

beforeEach(() => {
  h.result = { data: {}, error: null }
  h.calls = []
  h.captured = []
})

describe('mapForgotPasswordError', () => {
  it('maps the email rate limit by code', () => {
    const r = mapForgotPasswordError({
      message: 'x',
      code: 'over_email_send_rate_limit',
      status: 429,
    })
    expect(r).toEqual({ copy: { error: AUTH_RATE_LIMITED_ERROR, field: 'general' }, report: false })
  })

  it('maps the 60-second per-address throttle by message', () => {
    const r = mapForgotPasswordError({
      message: 'For security purposes, you can only request this after 42 seconds.',
      status: 429,
    })
    expect(r.copy.error).toBe(AUTH_RATE_LIMITED_ERROR)
    expect(r.report).toBe(false)
  })

  it('maps a captcha failure to the shared captcha message', () => {
    const r = mapForgotPasswordError({
      message: 'captcha protection: request disallowed (invalid-input-response)',
    })
    expect(r).toEqual({ copy: { error: TURNSTILE_ERROR, field: 'general' }, report: false })
  })

  it('maps a malformed address to the email field', () => {
    const r = mapForgotPasswordError({
      message: 'Unable to validate email address: invalid format',
      code: 'validation_failed',
    })
    expect(r.copy.field).toBe('email')
    expect(r.report).toBe(false)
  })

  it('reports anything else as a send failure', () => {
    const r = mapForgotPasswordError({ message: 'Error sending recovery email', status: 500 })
    expect(r).toEqual({ copy: FORGOT_PASSWORD_SEND_FAILED, report: true })
  })
})

describe('forgotPasswordAction', () => {
  it('says sent on success, which is also what an unknown email gets', async () => {
    const state = await forgotPasswordAction(null, form('nobody@example.test'))
    expect(state).toEqual({ success: true, email: 'nobody@example.test' })
    expect(h.calls).toHaveLength(1)
    expect(h.calls[0]?.options.redirectTo).toBe(
      'https://example.test/auth/callback?next=/reset-password'
    )
    expect(h.captured).toHaveLength(0)
  })

  it('shows the rate-limit message instead of "sent"', async () => {
    h.result.error = {
      message: 'email rate limit exceeded',
      code: 'over_email_send_rate_limit',
      status: 429,
    }
    const state = await forgotPasswordAction(null, form('owner@example.test'))
    expect(state).toEqual({ error: AUTH_RATE_LIMITED_ERROR, field: 'general' })
    expect(h.captured).toHaveLength(0)
  })

  it('shows the captcha message instead of "sent"', async () => {
    h.result.error = { message: 'captcha verification process failed', status: 400 }
    const state = await forgotPasswordAction(null, form('owner@example.test'))
    expect(state).toEqual({ error: TURNSTILE_ERROR, field: 'general' })
  })

  it('reports a failed send and shows it, without the address in the report', async () => {
    h.result.error = {
      message: 'Error sending recovery email',
      status: 500,
      code: 'unexpected_failure',
    }
    const state = await forgotPasswordAction(null, form('owner@example.test'))
    expect(state).toEqual(FORGOT_PASSWORD_SEND_FAILED)
    expect(h.captured).toHaveLength(1)
    expect(h.captured[0]?.message).toBe('Forgot-password failure: Error sending recovery email')
    expect(h.captured[0]?.message).not.toContain('owner@example.test')
    expect(h.captured[0]?.tags).toMatchObject({
      auth_action: 'forgot_password',
      auth_error_code: 'unexpected_failure',
      auth_error_status: '500',
    })
  })

  it('still asks for an email before calling Supabase', async () => {
    const state = await forgotPasswordAction(null, form('   '))
    expect(state).toEqual({ error: 'Email is required.', field: 'email' })
    expect(h.calls).toHaveLength(0)
  })
})
