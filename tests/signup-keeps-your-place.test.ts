// =============================================================================
// Ticket 370: sign-up keeps your place
// =============================================================================
// Pinned here:
//   - sign-up keeps a cleaned `next` on the account, and never an off-site one;
//   - onboarding reads it back; owner pages preselect the Owner role;
//   - the welcome email goes out once, after onboarding, with a role-aware button;
//   - a Save interrupted by sign-in finishes only when the URL and this
//     browser's marker agree, and only once;
//   - the proxy keeps the query string in `next`;
//   - "Resend Confirmation Email" never says whether an account exists.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  isWelcomePending,
  nextImpliesOwner,
  savedSignupNext,
} from '@/lib/services/auth/signupResume'
import {
  PENDING_SAVE_MAX_AGE_MS,
  claimPendingSave,
  pendingSaveReturnPath,
} from '@/lib/saves/pendingSave'
import { RESEND_WAIT_ERROR, mapResendError } from '@/lib/auth/resend-confirmation'
import { TURNSTILE_ERROR } from '@/lib/security/turnstile'

const h = vi.hoisted(() => ({
  getUser: vi.fn(),
  user: null as null | { id: string; email?: string; user_metadata: Record<string, unknown> },
  signUpData: [] as Record<string, unknown>[],
  metadataUpdates: [] as Record<string, unknown>[],
  emails: [] as { to: string; subject: string; role?: string }[],
}))

vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn(() => ({ auth: { getUser: h.getUser } })),
}))
vi.mock('@sentry/nextjs', () => ({ captureException: () => {} }))

vi.mock('@/lib/supabase/server', () => {
  const client = {
    auth: {
      signUp: async (args: { options: { data: Record<string, unknown> } }) => {
        h.signUpData.push(args.options.data)
        return {
          data: { user: { identities: [{ id: 'identity-1' }] }, session: null },
          error: null,
        }
      },
      getUser: async () => ({ data: { user: h.user } }),
      updateUser: async ({ data }: { data: Record<string, unknown> }) => {
        h.metadataUpdates.push(data)
        return {}
      },
    },
    from: () => ({ update: () => ({ eq: async () => ({}) }) }),
  }
  const service = {
    from: () => ({
      select: () => ({
        eq: () => ({ in: () => ({ maybeSingle: async () => ({ data: { role: 'supporter' } }) }) }),
      }),
    }),
  }
  return { createClient: async () => client, createServiceClient: () => service }
})

vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: (task: () => unknown) => {
    void task()
  },
}))
vi.mock('@/lib/email/resend', () => ({
  sendEmail: async (input: { to: string; subject: string; react: { role?: string } }) => {
    h.emails.push({ to: input.to, subject: input.subject, role: input.react?.role })
  },
}))
// Returns its props, so the test can read which role the email was built for.
vi.mock('@/lib/email/templates/welcome', () => ({
  WelcomeEmail: (props: { role?: string }) => props,
}))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }))
vi.mock('@/lib/analytics/server', () => ({ trackServerEvent: () => {} }))

import { NextRequest } from 'next/server'
import { proxy } from '@/proxy'

const { signUpAction } = await import('@/lib/actions/auth/signUp')
const { setOnboardingRoleAction } = await import('@/lib/actions/account/setOnboardingRole')

function signUpForm(next?: string): FormData {
  const fd = new FormData()
  fd.set('displayName', 'Test Person')
  fd.set('email', 'someone@example.test')
  fd.set('password', 'Correct-Horse-Battery1')
  if (next !== undefined) fd.set('next', next)
  return fd
}

function roleForm(role: 'supporter' | 'owner'): FormData {
  const fd = new FormData()
  fd.set('role', role)
  return fd
}

beforeEach(() => {
  h.getUser.mockReset()
  h.getUser.mockResolvedValue({ data: { user: null } })
  h.user = null
  h.signUpData = []
  h.metadataUpdates = []
  h.emails = []
})

// -----------------------------------------------------------------------------

describe('sign-up keeps where the person was going', () => {
  it('saves a cleaned same-site next and flags the welcome email', async () => {
    await signUpAction(
      null,
      signUpForm('/atlanta/business/some-cafe?pending_save=abc#write-review')
    )
    expect(h.signUpData[0]).toMatchObject({
      signup_next: '/atlanta/business/some-cafe?pending_save=abc#write-review',
      welcome_pending: true,
    })
  })

  it('never keeps an off-site next', async () => {
    for (const next of ['//evil.example', '/\\evil.example', 'https://evil.example/x', '']) {
      h.signUpData = []
      await signUpAction(null, signUpForm(next))
      expect(h.signUpData[0]).not.toHaveProperty('signup_next')
    }
  })

  it('sends no email at sign-up', async () => {
    await signUpAction(null, signUpForm('/pricing'))
    expect(h.emails).toEqual([])
  })

  it('reads the saved place back, cleaned again', () => {
    expect(savedSignupNext({ user_metadata: { signup_next: '/claim?plan=growth' } })).toBe(
      '/claim?plan=growth'
    )
    expect(savedSignupNext({ user_metadata: { signup_next: '//evil.example' } })).toBeNull()
    expect(savedSignupNext({ user_metadata: { signup_next: 42 } })).toBeNull()
    expect(savedSignupNext({ user_metadata: {} })).toBeNull()
    expect(savedSignupNext(null)).toBeNull()
  })

  it('preselects Owner only for business pages', () => {
    expect(nextImpliesOwner('/claim')).toBe(true)
    expect(nextImpliesOwner('/claim/abc?plan=growth')).toBe(true)
    expect(nextImpliesOwner('/add-business?as=creator')).toBe(true)
    expect(nextImpliesOwner('/dashboard/upgrade')).toBe(true)
    expect(nextImpliesOwner('/for-business')).toBe(true)
    expect(nextImpliesOwner('/claimed-elsewhere')).toBe(false)
    expect(nextImpliesOwner('/atlanta/business/cafe')).toBe(false)
    expect(nextImpliesOwner('//claim')).toBe(false)
    expect(nextImpliesOwner('')).toBe(false)
  })
})

describe('the welcome email waits for onboarding', () => {
  it('goes out once, built for the role picked, and clears its flags', async () => {
    h.user = {
      id: 'u1',
      email: 'someone@example.test',
      user_metadata: { welcome_pending: true, signup_next: '/claim', display_name: 'Test' },
    }
    await setOnboardingRoleAction(null, roleForm('owner'))
    expect(h.emails).toEqual([
      { to: 'someone@example.test', subject: 'Welcome to The BLACQList', role: 'owner' },
    ])
    expect(h.metadataUpdates[0]).toMatchObject({ welcome_pending: false, signup_next: null })
  })

  it('is not sent to accounts made before the change', async () => {
    h.user = { id: 'u2', email: 'old@example.test', user_metadata: {} }
    await setOnboardingRoleAction(null, roleForm('supporter'))
    expect(h.emails).toEqual([])
  })

  it('is not sent twice', async () => {
    h.user = { id: 'u3', email: 'x@example.test', user_metadata: { welcome_pending: false } }
    expect(isWelcomePending(h.user)).toBe(false)
    await setOnboardingRoleAction(null, roleForm('supporter'))
    expect(h.emails).toEqual([])
  })
})

// -----------------------------------------------------------------------------

describe('a Save interrupted by sign-in', () => {
  const ID = '11111111-2222-3333-4444-555555555555'
  let href = ''
  let store: Map<string, string>

  beforeEach(() => {
    store = new Map()
    vi.stubGlobal('window', {
      get location() {
        return new URL(href)
      },
      history: {
        state: null,
        replaceState: (_s: unknown, _t: string, url: string) => {
          href = new URL(url, href).toString()
        },
      },
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  const marker = (id: string, at: number) =>
    store.set('bl_pending_save', JSON.stringify({ id, at }))

  it('comes back to the same page, keeping its query and hash', () => {
    expect(
      pendingSaveReturnPath({ pathname: '/discover', search: '?q=coffee', hash: '#r' }, ID)
    ).toBe(`/discover?q=coffee&pending_save=${ID}#r`)
  })

  it('saves once when the URL and the marker agree, and tidies the URL', () => {
    const now = Date.now()
    href = `https://theblacqlist.com/atlanta/business/cafe?x=1&pending_save=${ID}`
    marker(ID, now - 1000)
    expect(claimPendingSave(ID, now)).toBe(true)
    expect(href).toBe('https://theblacqlist.com/atlanta/business/cafe?x=1')
    // A second button, or a refresh, does nothing.
    expect(claimPendingSave(ID, now)).toBe(false)
  })

  it('does nothing for a link someone else sent (no marker in this browser)', () => {
    href = `https://theblacqlist.com/atlanta/business/cafe?pending_save=${ID}`
    expect(claimPendingSave(ID)).toBe(false)
    expect(href).not.toContain('pending_save')
  })

  it('does nothing when the marker names another listing or is too old', () => {
    const now = Date.now()
    href = `https://theblacqlist.com/x?pending_save=${ID}`
    marker('another-id', now)
    expect(claimPendingSave(ID, now)).toBe(false)

    href = `https://theblacqlist.com/x?pending_save=${ID}`
    marker(ID, now - PENDING_SAVE_MAX_AGE_MS - 1)
    expect(claimPendingSave(ID, now)).toBe(false)
  })

  it("leaves another listing's param for its own button", () => {
    href = `https://theblacqlist.com/x?pending_save=${ID}`
    marker(ID, Date.now())
    expect(claimPendingSave('some-other-card')).toBe(false)
    expect(href).toContain('pending_save')
  })
})

// -----------------------------------------------------------------------------

describe('the proxy keeps the query in next', () => {
  it('sends a signed-out visitor to sign-in with path and query', async () => {
    const req = new NextRequest(
      new URL('https://theblacqlist.com/dashboard/upgrade?plan=growth&cycle=year')
    )
    const res = await proxy(req)
    const location = new URL(res.headers.get('location')!)
    expect(location.pathname).toBe('/sign-in')
    expect(location.searchParams.get('next')).toBe('/dashboard/upgrade?plan=growth&cycle=year')
    // Not loose on /sign-in as well.
    expect(location.searchParams.get('plan')).toBeNull()
  })

  it('leaves the /claim search public and gates one claim (374)', async () => {
    const search = await proxy(new NextRequest(new URL('https://theblacqlist.com/claim?q=bakery')))
    expect(search.headers.get('location')).toBeNull()

    const one = await proxy(
      new NextRequest(new URL('https://theblacqlist.com/claim/11111111-1111-4111-8111-111111111111'))
    )
    const location = new URL(one.headers.get('location')!)
    expect(location.pathname).toBe('/sign-in')
    expect(location.searchParams.get('next')).toBe('/claim/11111111-1111-4111-8111-111111111111')
  })
})

describe('resend confirmation', () => {
  it('tells apart only a wait and a failed robot check', () => {
    expect(mapResendError({ status: 429, message: 'x' })).toEqual({ error: RESEND_WAIT_ERROR })
    expect(
      mapResendError({
        message: 'For security purposes, you can only request this after 42 seconds.',
      })
    ).toEqual({ error: RESEND_WAIT_ERROR })
    expect(mapResendError({ message: 'captcha protection: request disallowed' })).toEqual({
      error: TURNSTILE_ERROR,
    })
    // Anything else, including "user not found", reads as sent.
    expect(mapResendError({ message: 'User not found', status: 400 })).toBeNull()
  })
})
