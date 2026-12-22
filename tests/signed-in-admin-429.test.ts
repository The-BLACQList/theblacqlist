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

import {
  FormHint,
  NewLabel,
  OptionalMark,
  RequiredStar,
  Words,
} from '@/components/admin/refresh/form'
import { RevokeLinkButton } from '@/components/admin/TesterLinkCard'
import { PILL_KIND } from '@/components/admin/testerBoardStyles'

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el)

/** What each look shows: spans the other look owns are dropped. */
function shows(markup: string, look: 'today' | 'new') {
  const drop =
    look === 'today'
      ? /<(\w+)[^>]*class="[^"]*\bhidden\b(?! look-new:hidden)[^"]*look-new:(inline|block)[^"]*"[^>]*>[^<]*<\/\1>/g
      : /<(\w+)[^>]*class="[^"]*look-new:hidden[^"]*"[^>]*>[^<]*<\/\1>/g
  return markup
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(drop, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

afterEach(() => vi.unstubAllEnvs())

describe('form parts', () => {
  it('keeps the wording today and marks optional fields in the new look', () => {
    const mark = html(
      createElement(
        'label',
        null,
        'Owner Email',
        createElement(OptionalMark, { today: '(optional)' })
      )
    )
    expect(shows(mark, 'today')).toBe('Owner Email (optional)')
    expect(shows(mark, 'new')).toBe('Owner Email · Optional')
  })

  it('drops the required star in the new look only', () => {
    const star = html(createElement(RequiredStar, {}))
    expect(star).toContain('look-new:hidden')
    expect(star).toContain('*')
  })

  it('shows one of two wordings, never both', () => {
    const words = html(
      createElement(Words, { today: 'Shared (up to 15 people)' }, 'Shared · Up to 15 People')
    )
    expect(shows(words, 'today')).toBe('Shared (up to 15 people)')
    expect(shows(words, 'new')).toBe('Shared · Up to 15 People')
  })

  it('moves the example from the box to the hint', () => {
    const hint = html(
      createElement(FormHint, { id: 'h', today: 'Shown on the card.', example: 'Atlanta' })
    )
    expect(hint).toContain('id="h"')
    expect(shows(hint, 'today')).toBe('Shown on the card.')
    expect(shows(hint, 'new')).toBe('Shown on the card. Example: Atlanta')
  })

  it('gives a field with no visible label one in the new look', () => {
    const label = html(createElement(NewLabel, { htmlFor: 'q', optional: true }, 'Search'))
    expect(label).toContain('for="q"')
    expect(label).toMatch(/class="[^"]*\bhidden\b[^"]*look-new:block/)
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
    expect(shows(button, 'today')).toBe('Revoke')
    expect(shows(button, 'new')).toBe('Revoke Atlanta Owners')
  })
})
