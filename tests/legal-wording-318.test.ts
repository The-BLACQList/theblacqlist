// Ticket 318: founder review of the live Privacy Policy and Terms, 2026-12-05.
// Spend data is described as "aggregated", never "anonymized" (founder: "Just
// 'aggregated'"). Analytics lines keep "anonymized". Read as source, like
// tests/spend-vocabulary.test.ts, since these are Server Components.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8').replace(/\s+/g, ' ')
const privacy = read('app/(public)/privacy/PrivacyPolicy.tsx')
const terms = read('app/(public)/terms/TermsOfService.tsx')
const communitySpend = read('components/signed-in/member/CollectiveView.tsx')

describe('legal wording (ticket 318)', () => {
  it('describes spend data as aggregated, not anonymized', () => {
    expect(privacy).toContain('Generate aggregated community spend data for public display on the Circulation Map')
    expect(privacy).toContain('Generate aggregated community spend totals')
    expect(terms).toContain('You consent to your spend data being included in community aggregate totals')
    for (const text of [privacy, terms]) expect(text).not.toMatch(/anonymized,? (aggregated )?(community )?spend/i)
  })

  it('says aggregated on the signed-in community spend page too (founder 2026-12-05)', () => {
    expect(communitySpend).toContain('All totals are aggregated.')
    expect(communitySpend).not.toContain('All totals are anonymized')
  })

  it('keeps "anonymized" for analytics data', () => {
    expect(privacy).toContain('Anonymized analytics data')
  })

  it('has no doubled "The" before the brand name', () => {
    for (const text of [privacy, terms]) expect(text).not.toMatch(/\bThe The BLACQList\b/)
  })
})
