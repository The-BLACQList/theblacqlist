import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { EditorialRichTextDisplay } from '@/components/editorial/EditorialRichTextDisplay'
import {
  firstPullQuote,
  inlineHrefs,
  isBulletList,
  parseInline,
  quoteLines,
  stripInline,
} from '@/lib/editorial/inline'

// Ticket 471: the reviews guide is written with bold, italics, bullet lists and
// two-line review quotes, so editorial bodies learn all four. Bodies without
// them must render exactly as before.

const html = (body: string, variant?: 'story') =>
  renderToStaticMarkup(createElement(EditorialRichTextDisplay, { body, variant }))

describe('parseInline emphasis', () => {
  it('marks bold and italic runs', () => {
    expect(parseInline('A **bold** and *quiet* word.')).toEqual([
      { type: 'text', text: 'A ' },
      { type: 'text', text: 'bold', bold: true },
      { type: 'text', text: ' and ' },
      { type: 'text', text: 'quiet', italic: true },
      { type: 'text', text: ' word.' },
    ])
  })

  it('keeps a link inside bold', () => {
    expect(parseInline('**[Find a Business →](/discover)**')).toEqual([
      { type: 'link', text: 'Find a Business →', href: '/discover', kind: 'internal', bold: true },
    ])
    expect(inlineHrefs('**[Go](/discover)**')).toEqual([{ href: '/discover', kind: 'internal' }])
  })

  it('still refuses an unsafe link inside bold', () => {
    const tokens = parseInline('**[here](javascript:alert(1))**')
    expect(tokens.some((t) => t.type === 'link')).toBe(false)
    expect(tokens.map((t) => t.text).join('')).not.toContain('javascript')
  })

  it('leaves lone or spaced stars as text', () => {
    for (const s of ['5 * 3 * 2', 'a lone * star', '*unclosed', '** spaced **']) {
      expect(parseInline(s)).toEqual([{ type: 'text', text: s }])
    }
  })

  it('strips the markers for plain-text places', () => {
    expect(stripInline('**Spam and advertising**, including *“promos”*.')).toBe(
      'Spam and advertising, including “promos”.'
    )
  })
})

describe('quotes and lists', () => {
  it('reads a two-line quote as two lines', () => {
    expect(quoteLines('> ⭐⭐⭐⭐⭐  \n> Great food! Definitely coming back.')).toEqual([
      '⭐⭐⭐⭐⭐',
      'Great food! Definitely coming back.',
    ])
    expect(firstPullQuote('Intro.\n\n> ⭐⭐⭐\n> Too loud for me.')).toBe('⭐⭐⭐ Too loud for me.')
  })

  it('knows a bullet list', () => {
    expect(isBulletList('- One\n- Two')).toBe(true)
    expect(isBulletList('- One\nTwo')).toBe(false)
    expect(isBulletList('A five-star rating - maybe.')).toBe(false)
  })

  it('renders stars over words with no stray marker', () => {
    const out = html('> ⭐⭐⭐⭐⭐\n> Great food! Definitely coming back.')
    expect(out).toContain('<blockquote')
    expect(out).toContain('⭐⭐⭐⭐⭐</span><br/>')
    expect(out).not.toContain('&gt;')
  })

  it('renders a list with bold lead-ins', () => {
    const out = html('- **Spam and advertising**, including promos.\n- A one-star rating.')
    expect(out).toContain('<ul')
    expect(out.match(/<li>/g)).toHaveLength(2)
    expect(out).toContain(
      '<strong class="font-semibold"><span>Spam and advertising</span></strong>'
    )
    expect(out).not.toContain('- ')
    expect(out).not.toContain('**')
  })

  it('renders italics and a bold link', () => {
    const out = html('Past the *“Amazing!”*.\n\n**[Find a Business →](/discover)**')
    expect(out).toContain('<em><span>“Amazing!”</span></em>')
    expect(out).toMatch(/<strong class="font-semibold"><a [^>]*href="\/discover"/)
  })
})

describe('older bodies are unchanged', () => {
  it('renders headings, a one-line quote, links and line breaks as before', () => {
    const body =
      '## A heading\n\n### A smaller one\n\n> One quote with a [link](/discover).\n\nLine one\nline two.'
    const out = html(body)
    expect(out).toContain('<h2 class="font-headline text-brand-black text-xl mt-8">A heading</h2>')
    expect(out).toContain(
      '<h3 class="font-headline text-brand-black text-lg mt-6">A smaller one</h3>'
    )
    expect(out).toContain('<span>One quote with a </span><a class=')
    expect(out).toContain('<span>Line one</span><br/>')
    expect(out).not.toContain('<strong')
    expect(out).not.toContain('<em')
    expect(out).not.toContain('<ul')
  })

  it('keeps the story drop cap on the first paragraph', () => {
    const out = html('> Pull quote.\n\nFirst words here.', 'story')
    expect(out).toMatch(/<p class="[^"]*first-letter:float-left[^"]*"><span><span>First words/)
  })

  it('the other launch pieces use no stars or bullet lines, so they look the same', () => {
    const seed = readFileSync('scripts/seed-editorial-launch.ts', 'utf8')
    const start = seed.indexOf("slug: 'reviews-that-do-real-work'")
    const end = seed.indexOf("title: 'Start Here: Your First Week as an Owner'")
    const others = seed.slice(0, start) + seed.slice(end)
    const bodies = [...others.matchAll(/body: `([^`]*)`/g)].map((m) => m[1] ?? '')
    expect(bodies.length).toBeGreaterThan(5)
    for (const b of bodies) {
      expect(b).not.toContain('*')
      expect(b.split('\n').some((l) => l.trim().startsWith('- '))).toBe(false)
    }
  })
})
