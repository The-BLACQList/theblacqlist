// =============================================================================
// Ticket 429 (Signed-In Refresh): admin content tables, forms, users, testers.
//   * one markup, two looks: today's words stay, the new ones sit beside them
//   * optional fields say so, and a hint replaces the example in the box
//   * states read as words in the four pills, never color alone
// =============================================================================

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/actions/admin/testerLinks', () => ({
  createTesterLinkAction: vi.fn(),
  revokeTesterLinkAction: vi.fn(),
}))

import { FormHint, FieldLabel, OptionalMark } from '@/components/admin/refresh/form'
import { RevokeLinkButton } from '@/components/admin/TesterLinkCard'
import { PILL_KIND } from '@/components/admin/testerBoardStyles'

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el)

/** The words a person reads. */
const shows = (markup: string) =>
  markup
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()

afterEach(() => vi.unstubAllEnvs())

describe('form parts', () => {
  it('marks optional fields', () => {
    const mark = html(createElement('label', null, 'Owner Email', createElement(OptionalMark)))
    expect(shows(mark)).toBe('Owner Email · Optional')
  })

  it('moves the example from the box to the hint', () => {
    const hint = html(
      createElement(FormHint, { id: 'h', text: 'Shown on the card.', example: 'Atlanta' })
    )
    expect(hint).toContain('id="h"')
    expect(shows(hint)).toBe('Shown on the card. Example: Atlanta')
  })

  it('gives a field with no visible label one', () => {
    const label = html(FieldLabel({ htmlFor: 'q', optional: true, children: 'Search' }))
    expect(label).toContain('for="q"')
    expect(label).not.toMatch(/\bhidden\b|sr-only/)
    expect(label).toContain('· Optional')
  })
})

describe('testers', () => {
  it('gives every spot state one of the four pills', () => {
    expect(PILL_KIND).toEqual({
      quiet: 'waiting',
      free_waiting: 'waiting',
      just_joined: 'plain',
      walking: 'plain',
      done: 'done',
      free_used: 'done',
      ended: 'plain',
    })
  })

  it('names the link a Revoke button revokes', () => {
    const button = html(
      createElement(RevokeLinkButton, { inviteId: 'i1', label: 'Atlanta Owners' })
    )
    expect(shows(button)).toBe('Revoke Atlanta Owners')
  })
})
