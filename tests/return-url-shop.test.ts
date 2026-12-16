// getReturnUrl(): where Stripe sends a shopper or seller back (marketplace
// vetting, piece 1). A Preview returns to its branch address, the one a
// tester is signed in on, not the per-deployment address getAppUrl() uses.

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { getAppUrl, getReturnUrl } from '@/lib/env'

const KEYS = ['NEXT_PUBLIC_APP_URL', 'VERCEL_URL', 'VERCEL_BRANCH_URL', 'VERCEL_ENV'] as const
const ORIGINAL = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]))

beforeEach(() => {
  for (const k of KEYS) delete process.env[k]
})

afterEach(() => {
  for (const k of KEYS) {
    if (ORIGINAL[k] === undefined) delete process.env[k]
    else process.env[k] = ORIGINAL[k]
  }
})

describe('getReturnUrl', () => {
  it('uses the configured site address first, trailing slash dropped', () => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://theblacqlist.com/'
    process.env.VERCEL_ENV = 'preview'
    process.env.VERCEL_BRANCH_URL = 'app-git-staging-shop-team.vercel.app'
    expect(getReturnUrl()).toBe('https://theblacqlist.com')
  })

  it('returns a Preview to its branch address, not the deployment address', () => {
    process.env.VERCEL_ENV = 'preview'
    process.env.VERCEL_URL = 'app-abc123-team.vercel.app'
    process.env.VERCEL_BRANCH_URL = 'app-git-staging-shop-team.vercel.app'
    expect(getReturnUrl()).toBe('https://app-git-staging-shop-team.vercel.app')
    expect(getAppUrl()).toBe('https://app-abc123-team.vercel.app')
  })

  it('falls back to the deployment address on a Preview with no branch address', () => {
    process.env.VERCEL_ENV = 'preview'
    process.env.VERCEL_URL = 'app-abc123-team.vercel.app'
    expect(getReturnUrl()).toBe('https://app-abc123-team.vercel.app')
  })

  it('ignores the branch address outside a Preview', () => {
    process.env.VERCEL_ENV = 'production'
    process.env.VERCEL_URL = 'app-abc123-team.vercel.app'
    process.env.VERCEL_BRANCH_URL = 'app-git-main-team.vercel.app'
    expect(getReturnUrl()).toBe('https://app-abc123-team.vercel.app')
  })

  it('uses localhost in local dev', () => {
    expect(getReturnUrl()).toBe('http://localhost:3000')
  })
})
