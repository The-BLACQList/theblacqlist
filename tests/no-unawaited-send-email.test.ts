// =============================================================================
// No fire-and-forget email (ticket 328)
// =============================================================================
// `void sendEmail(...)` starts the send and returns the response at once. On
// Vercel nothing keeps the function alive after that, so the email can be cut
// off. The welcome, claim and verification-request emails were sent this way.
// They now run in `after()` from next/server, which keeps the function alive
// until the task finishes. This test stops the old pattern coming back.
// =============================================================================

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

import { describe, it, expect } from 'vitest'

const ROOTS = ['app', 'lib']

function sourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full))
    else if (/\.(ts|tsx)$/.test(name)) out.push(full)
  }
  return out
}

describe('email sends', () => {
  it('never fire and forget sendEmail', () => {
    const offenders = ROOTS.flatMap((root) => sourceFiles(join(process.cwd(), root)))
      .filter((file) => /\bvoid\s+sendEmail\s*\(/.test(readFileSync(file, 'utf8')))
      .map((file) => relative(process.cwd(), file))
    expect(offenders).toEqual([])
  })

  it.each([
    // Ticket 370: the welcome email moved here from signUp.ts.
    'lib/actions/account/setOnboardingRole.ts',
    'lib/actions/claims/createClaim.ts',
    'lib/actions/owner/submitVerificationRequest.ts',
  ])('%s sends its email in after()', (file) => {
    const src = readFileSync(join(process.cwd(), file), 'utf8')
    expect(src).toMatch(/import \{[^}]*\bafter\b[^}]*\} from 'next\/server'/)
    expect(src).toMatch(/after\(\(\) =>\s*sendEmail\(/)
  })
})
