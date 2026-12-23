// =============================================================================
// Community-spend vocabulary
// =============================================================================
// The product publishes a one-hop sum: one approved receipt, counted once,
// consumer -> business. Nothing follows the dollar after that.
//
// It used to publish that sum under the word "circulated" on four surfaces.
// "Circulation" is an economics term for multi-hop velocity — a dollar counted
// again on each hand it passes through — and the schema cannot express a second
// hop even in principle: flow_nodes.node_type CHECKs to 'business' | 'city', so
// business -> city is the only edge that exists. There is no business-to-
// business data to accumulate.
//
// `[Decision — founder, 2026-08-16]` Figures are labeled for what they measure.
// "Circulation" stays mission language in the vision, PRD, pitch and partner
// materials; it never labels a number.
//
// This file guards the labels by parsing source, because vitest runs
// environment: 'node' with no jsdom and these are Server Components that cannot
// be rendered here — the same technique tests/aggregate-privacy.test.ts uses.
//
// Non-vacuity: every assertion below failed against the pre-change source. The
// strings it forbids were all present on 9e55a8e.
// =============================================================================

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'

function read(file: string): string {
  return readFileSync(path.resolve(process.cwd(), file), 'utf8')
}

// The surfaces that render a community-spend figure with a label attached.
const FIGURE_SURFACES = [
  'app/(public)/flow-map/page.tsx',
  'components/flow-map/FlowSummaryCards.tsx',
  'components/flow-map/silo/SiloExperience.tsx',
  'components/flow-map/silo/SiloPanels.tsx',
  'components/flow-map/silo/SiloList.tsx',
  'lib/spend/silo-layout.ts',
  'components/home/ImpactBand.tsx',
] as const

describe('community-spend vocabulary', () => {
  it('no surface that renders a figure labels it "circulated"', () => {
    for (const file of FIGURE_SURFACES) {
      const source = read(file)

      // Strip comments before asserting. The explanatory comments in these
      // files necessarily contain the word — that is the point of them, and a
      // guard that forbade the explanation would delete its own rationale.
      const withoutComments = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

      expect(withoutComments, `${file} must not label a figure "circulated"`).not.toMatch(
        /circulat/i
      )
    }
  })

  it('labels the flow-map figure for the one hop it measures', () => {
    const source = read('app/(public)/flow-map/page.tsx')
    expect(source).toContain('spent with businesses on the list')
  })

  it('does not call admin-approved receipts "verified"', () => {
    // An admin reviewed a receipt. Nothing reconciled it against a payment
    // processor, so "verified" claims a check that never happened.
    const source = read('components/flow-map/FlowSummaryCards.tsx')
    expect(source).not.toMatch(/Verified (community spend|receipts)/)
    expect(source).toContain('Reported community spend')
  })

  it('My Spending never calls the shopper\'s receipts "verified" (ticket 287)', () => {
    // Same reason as above, on the shopper's own page. Comments included: the
    // page's own description should not make the claim either.
    const source =
      read('app/account/spending/page.tsx') + read('components/signed-in/member/SpendingView.tsx')
    expect(source).not.toMatch(/verified/i)
    expect(source).toContain('Counted Spend')
    // Follow-up, founder 2026-11-26: no timing promise, Title Case empty-state headings.
    expect(source).not.toMatch(/business\s+days/i)
    expect(source).toContain('Nothing Approved Yet')
    expect(source).toContain('No Spending Tracked Yet')
  })

  it('the support post and share flow carry no "verified" stamp (ticket 288)', () => {
    // Founder 2026-11-27: "No stamp". A team-approved receipt got the same
    // "Verified by The BLACQList" stamp as an owner-approved one, and neither
    // was checked against a payment. The internal stage name 'verified' is code,
    // so the check is on the words the shopper sees, not the identifier.
    const shopperFiles = [
      'lib/share/captions.ts',
      'lib/share/composeSupportCard.ts',
      'components/support-share/SupportPostStudio.tsx',
      'app/account/receipts/[id]/share/page.tsx',
      'app/account/receipts/[id]/counted/page.tsx',
      'components/signed-in/member/ReceiptSubpages.tsx',
      'components/signed-in/member/ReceiptsView.tsx',
      'lib/email/templates/receipt-counted.tsx',
    ]
    for (const file of shopperFiles) {
      const source = read(file)
      expect(source, file).not.toMatch(/Verified by The BLACQList/)
      expect(source, file).not.toMatch(/verified (post|stamp|support)/i)
      expect(source, file).not.toMatch(/support is verified/i)
    }
  })

  it('owners approve receipts, they do not "verify" them (ticket 288)', () => {
    // Founder 2026-11-27: "Switch to Approve".
    const page = read('app/dashboard/receipts/page.tsx')
    expect(page).toContain('Receipts to Review')
    expect(page).not.toMatch(/\bverif(y|ied)\b/i)
    const view = read('components/signed-in/owner/OwnerReceiptsView.tsx')
    expect(view).toContain('title="Receipts to Review"')
    expect(view).not.toMatch(/\bverif(y|ied)\b/i)
    const row = read('components/signed-in/owner/OwnerReceiptList.tsx')
    expect(row).toContain("'Approve'")
    expect(row).not.toMatch(/'Verify'|Verifying…/)
    const email = read('lib/email/templates/receipt-to-verify.tsx')
    expect(email).toContain('A Receipt to Review')
    expect(email).not.toMatch(/you verif(y|ied)|Verify the Receipt|A Receipt to Verify/)
    expect(read('lib/account/shellNav.ts')).not.toContain('Receipts to Verify')
  })
})

// Deliberately NOT asserted here: that the methodology doc carries the
// definition these labels depend on. That doc lands in its own PR, and a guard
// referencing it would make these two PRs order-dependent — the copy PR would
// fail CI whenever it merged first. The doc's own suite guards the doc.
