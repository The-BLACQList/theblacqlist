// =============================================================================
// Ticket 419: the four board misses the founder saw on Preview (2026-12-20).
//   1. Saved: the save button is Near-Black / Edge on the new look, never gold
//   2. Receipts: no summary card (tested in signed-in-member-receipts-419)
//   3. Receipts: the invite line is body-size with the kit's Amber text link,
//      and every other page keeps today's small orange line
//   4. Phones: the Report pill hides under the one bar, and the Menu drawer
//      offers Report a Problem instead
// =============================================================================

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { UnlistedInvite } from '@/components/spend/UnlistedInvite'

const src = (f: string) => readFileSync(path.join(process.cwd(), f), 'utf8')

describe('Saved: the kit save button', () => {
  const save = src('components/entity-page/SaveButton.tsx')
  const kit = save.slice(save.indexOf('  kit: {'), save.indexOf('}', save.indexOf('  kit: {')))

  it('has a kit surface with no gold in it', () => {
    expect(kit).toContain("saved: 'bg-ground text-white")
    expect(kit).toContain('border-[#85838A]')
    expect(kit).not.toMatch(/gold|amber|brand-black/)
  })
  it('the Saved page uses it', () => {
    expect(src('components/signed-in/member/SavedView.tsx')).toContain('surface="kit"')
  })
})

describe('Receipts: the invite line', () => {
  it('on the new look: 16px body text and an Amber text link', () => {
    const h = renderToStaticMarkup(createElement(UnlistedInvite, { businessName: 'Corner Store', newLook: true }))
    expect(h).toContain('font-body text-base text-charcoal')
    expect(h).toContain('text-amber underline')
    expect(h).not.toContain('text-xs')
    expect(h).not.toContain('amber-700')
  })
  it("everywhere else: today's markup, unchanged", () => {
    const h = renderToStaticMarkup(createElement(UnlistedInvite, { businessName: 'Corner Store' }))
    expect(h).toContain('<p class="font-body text-xs text-charcoal-soft">')
    expect(h).toContain(
      'class="inline-flex items-center min-h-11 font-subhead text-xs font-semibold text-amber-700 underline underline-offset-2 hover:text-brand-black focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold/60 rounded"'
    )
  })
  it('the Receipts page passes newLook', () => {
    expect(src('components/signed-in/member/ReceiptsView.tsx')).toContain('businessName={r.businessName} newLook />')
  })
})

describe('Phones: the Report pill and the Menu drawer', () => {
  it('the pill carries report-pill, and it hides under the one bar below lg', () => {
    expect(src('components/feedback/ReportProblemButton.tsx')).toContain("'report-pill lift-over-quick-bar fixed")
    expect(src('app/globals.css')).toMatch(
      /@media \(width < 64rem\) \{\s*body:has\(\[data-one-bar\]\) \.report-pill \{\s*display: none;/
    )
  })
  it('the drawer offers Report a Problem through the report bridge, only with the one bar', () => {
    const rail = src('components/nav/NavRail.tsx')
    expect(rail).toContain("import { useReportOpener } from '@/lib/feedback/reportBridge'")
    expect(rail).toMatch(/props\.oneBar && openReport/)
    expect(rail).toContain('Report a Problem')
    expect(rail).toContain('<RailPanel {...props} inDrawer onReport={onReport} />')
    // The desktop rail never gets it: the pill shows there.
    expect(rail).toContain('<RailPanel {...props} />')
  })
  it('hands focus to the dialog, and back to Menu when it closes', () => {
    const rail = src('components/nav/NavRail.tsx')
    expect(rail).toContain('openReport(menuRef.current)')
    expect(rail).toMatch(/onCloseAutoFocus=\{\(e\) => \{[\s\S]*?handingOff\.current[\s\S]*?e\.preventDefault\(\)/)
  })
})
