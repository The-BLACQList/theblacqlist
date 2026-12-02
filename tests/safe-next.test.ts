import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { safeNext, safeNextOrNull } from '@/lib/services/auth/safeNext'
import { postSignInDestination } from '@/lib/services/auth/onboarding'

/**
 * Ticket 305: open redirect after sign-in. Measured on staging 2026-12-02:
 * `/sign-in?next=/%5Cexample.invalid` sent the browser to
 * `http://example.invalid/`, because browsers read `/\host` as `//host` and the
 * old check only refused a leading `//`.
 */

const FALLBACK = '/account'
const read = (rel: string) => readFileSync(path.resolve(__dirname, '..', rel), 'utf8')

describe('safeNext refuses anything that could leave the site', () => {
  const unsafe: Array<[string, string | null | undefined]> = [
    ['backslash host', '/\\example.invalid'],
    ['encoded backslash host', '/%5Cexample.invalid'],
    ['lowercase encoded backslash', '/%5cexample.invalid'],
    ['protocol-relative', '//example.invalid'],
    ['protocol-relative with path', '//example.invalid/dashboard'],
    ['tab before the host', '/\t/example.invalid'],
    ['literal backslash-t', '/\\t/example.invalid'],
    ['newline before the host', '/\n/example.invalid'],
    ['carriage return', '/\r/example.invalid'],
    ['encoded tab', '/%09/example.invalid'],
    ['NUL byte', '/\u0000/example.invalid'],
    ['encoded slashes', '%2F%2Fexample.invalid'],
    ['slash then encoded slash', '/%2Fexample.invalid'],
    ['double-encoded slash', '/%252Fexample.invalid'],
    ['double-encoded backslash', '/%255Cexample.invalid'],
    ['backslash later in the path', '/account\\..\\x'],
    ['https url', 'https://example.invalid'],
    ['http url', 'http://example.invalid/account'],
    ['javascript scheme', 'javascript:alert(1)'],
    ['bare javascript scheme', 'javascript:'],
    ['data scheme', 'data:text/html,hi'],
    ['relative path', 'dashboard'],
    ['leading space', ' /dashboard'],
    ['empty', ''],
    ['null', null],
    ['undefined', undefined],
  ]

  for (const [label, raw] of unsafe) {
    it(`${label} → fallback`, () => {
      expect(safeNext(raw, FALLBACK)).toBe(FALLBACK)
      expect(safeNextOrNull(raw)).toBeNull()
    })
  }
})

describe('safeNext keeps paths on this site', () => {
  const kept: Array<[string, string]> = [
    ['/', '/'],
    ['/dashboard', '/dashboard'],
    ['/dashboard/upgrade', '/dashboard/upgrade'],
    ['/claim/abc?x=1', '/claim/abc?x=1'],
    ['/account/saved?tab=lists&sort=new', '/account/saved?tab=lists&sort=new'],
    ['/atlanta/restaurants/some-place#reviews', '/atlanta/restaurants/some-place#reviews'],
    ['/claim/abc?x=1#top', '/claim/abc?x=1#top'],
    ['/add-business?as=creator', '/add-business?as=creator'],
    ['/search?q=50%25off', '/search?q=50%25off'],
    ['/search?q=a%2Fb', '/search?q=a%2Fb'],
    ['/reset-password', '/reset-password'],
  ]

  for (const [raw, expected] of kept) {
    it(`${raw} is kept`, () => {
      expect(safeNext(raw, FALLBACK)).toBe(expected)
    })
  }

  it('never returns a value that resolves to another origin', () => {
    for (const raw of ['/a/../b', '/./x', '/%2e%2e/x']) {
      const out = safeNext(raw, FALLBACK)
      expect(new URL(out, 'https://theblacqlist.test').origin).toBe('https://theblacqlist.test')
    }
  })
})

describe('sign-in destination (the staging repro)', () => {
  const onboarded = { user_metadata: { onboarding_completed_at: '2026-12-01T00:00:00Z' } }

  it('ignores /\\host and its encoded form', () => {
    expect(postSignInDestination('/\\example.invalid', onboarded)).toBe('/account')
    expect(postSignInDestination('/%5Cexample.invalid', onboarded)).toBe('/account')
    expect(postSignInDestination('/\t/example.invalid', onboarded, true)).toBe('/dashboard')
  })

  it('still honours a real path', () => {
    expect(postSignInDestination('/claim/abc?x=1', onboarded)).toBe('/claim/abc?x=1')
  })
})

describe('wiring: every next-driven redirect goes through safeNext', () => {
  const sites = [
    'app/auth/callback/route.ts',
    'lib/actions/auth/confirmOtp.ts',
    'lib/services/auth/onboarding.ts',
    'app/onboarding/_components/OnboardingFlow.tsx',
  ]

  for (const rel of sites) {
    it(rel, () => {
      const src = read(rel)
      expect(src).toContain("from '@/lib/services/auth/safeNext'")
      expect(src).not.toContain('isSafeRedirect')
      expect(src).not.toMatch(/next\.startsWith\('\/'\)/)
    })
  }

  it('sign-in still hands `next` to postSignInDestination', () => {
    expect(read('lib/actions/auth/signIn.ts')).toContain(
      'redirect(postSignInDestination(next, data.user, ownsPages))'
    )
  })
})
