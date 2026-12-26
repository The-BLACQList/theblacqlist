import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Ticket 500: after Create Account on a phone, "Check Your Inbox" sat above the
// screen because the short success card replaced a long form.
const page = readFileSync('app/(auth)/sign-up/page.tsx', 'utf8')

describe('sign-up success message (ticket 500)', () => {
  it('scrolls to and focuses the heading once sign-up succeeds', () => {
    const effect = page.slice(page.indexOf('useEffect(() => {'), page.indexOf('}, [isSuccess])'))
    expect(effect).toContain('if (!isSuccess) return')
    expect(effect).toContain('focus({ preventScroll: true })')
    expect(effect).toContain("scrollIntoView({ block: 'center'")
  })

  it('puts the ref and a focus target on the "Check Your Inbox" heading', () => {
    expect(page).toMatch(
      /<h1\s+ref=\{successHeadingRef\}\s+tabIndex=\{-1\}[^>]*>\s*Check Your Inbox\s*<\/h1>/
    )
  })

  it('runs the effect before the early return, so hook order never changes', () => {
    expect(page.indexOf('}, [isSuccess])')).toBeLessThan(page.indexOf('if (isSuccess) {'))
  })
})
