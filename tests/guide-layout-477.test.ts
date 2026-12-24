import { existsSync, readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'

import { EditorialRichTextDisplay } from '@/components/editorial/EditorialRichTextDisplay'
import {
  type Block,
  featureArticle,
  parseBlocks,
  slugify,
  splitStory,
  starCount,
} from '@/lib/editorial/blocks'
import { firstPullQuote } from '@/lib/editorial/inline'
import { SCREEN_SIZE } from '@/lib/editorial/photos'

// Ticket 477: the photo-cover layout is written as marks inside a plain body.
// Every mark has to parse, and nothing an admin types may be lost or unsafe.

const IMG = '/images/editorial/braiding-chair.webp'
const only = (body: string): Block => {
  const blocks = parseBlocks(body)
  expect(blocks).toHaveLength(1)
  return blocks[0]!
}
const html = (body: string) =>
  renderToStaticMarkup(createElement(EditorialRichTextDisplay, { body, variant: 'guide' }))
const textOf = (body: string) => JSON.stringify(parseBlocks(body))

describe('each mark parses', () => {
  it('a photo with a caption, and a pair', () => {
    expect(only(`![Braids](${IMG} "At the chair.")`)).toEqual({
      type: 'photos',
      photos: [{ src: IMG, alt: 'Braids', caption: 'At the chair.' }],
    })
    expect(only(`![A](${IMG})\n![B](${IMG})`)).toMatchObject({
      type: 'photos',
      photos: [{ alt: 'A', caption: null }, { alt: 'B' }],
    })
  })

  it.each(['summary', 'jump', 'questions', 'lines'])('a :::%s list', (name) => {
    expect(only(`:::${name}\n- One\n- Two\n:::`)).toEqual({ type: name, items: ['One', 'Two'] })
  })

  it('a pull quote, a tip with and without its own label, and a space', () => {
    expect(only(':::pull\nBoth can\nbe true.\n:::')).toEqual({
      type: 'pull',
      text: 'Both can be true.',
    })
    expect(only(':::tip\n### Before You Go\nAsk.\n:::')).toEqual({
      type: 'tip',
      label: 'Before You Go',
      text: 'Ask.',
    })
    expect(only(':::tip\nAsk.\n:::')).toMatchObject({ label: 'Try This' })
    expect(only('---')).toEqual({ type: 'space' })
  })

  it('a comparison, with stars counted off the quote', () => {
    const b = only(
      ':::compare\n### Vague\n> ⭐⭐⭐⭐⭐\n> Great!\nTells nothing.\n\n### Specific\nAnd this.\n> The oxtails.\n:::'
    )
    expect(b).toEqual({
      type: 'compare',
      sides: [
        { label: 'Vague', lead: null, stars: 5, quote: 'Great!', note: 'Tells nothing.' },
        { label: 'Specific', lead: 'And this.', stars: null, quote: 'The oxtails.', note: null },
      ],
    })
  })

  it('two ruled columns', () => {
    expect(only(':::columns\n### Remove\n- Spam\n\n### Keep\n- One star\n:::')).toEqual({
      type: 'columns',
      columns: [
        { heading: 'Remove', items: ['Spam'] },
        { heading: 'Keep', items: ['One star'] },
      ],
    })
  })

  it('a product picture with numbered notes, a phone picture and a link', () => {
    const b = only(
      `:::screen\n![Form](${IMG} "The form.")\n![](${IMG})\n### Rate it. {10 12.5}\nEach one.\n### Title it. {300}\nShort.\n[Find One](/discover)\n:::`
    )
    expect(b).toMatchObject({
      type: 'screen',
      photo: { alt: 'Form' },
      phone: { src: IMG },
      notes: [
        { title: 'Rate it.', text: 'Each one.', top: 10, phoneTop: 12.5 },
        { title: 'Title it.', top: 100, phoneTop: 100 },
      ],
      steps: [],
      link: { label: 'Find One', href: '/discover' },
    })
  })

  it('the end band', () => {
    expect(only(':::end\nIt starts with you.\n[Go](/discover)\n:::')).toEqual({
      type: 'end',
      heading: 'It starts with you.',
      label: 'Go',
      href: '/discover',
    })
  })

  it('counts stars only on a line of stars', () => {
    expect(starCount('⭐⭐⭐')).toBe(3)
    expect(starCount('⭐ nice')).toBeNull()
    expect(starCount(undefined)).toBeNull()
  })
})

describe('nothing unsafe shows, and nothing typed is lost', () => {
  it.each([
    'https://evil.test/x.webp',
    '//evil.test/x.webp',
    'javascript:alert(1)',
    'data:image/png;base64,AAAA',
    '/images/editorial/../../secret.webp',
    '/images/other/x.webp',
  ])('an image at %s becomes its alt text', (src) => {
    const out = html(`![A quiet room](${src} "Caption")`)
    expect(out).not.toContain('<img')
    expect(out).toContain('A quiet room')
    expect(out).not.toContain(src)
  })

  it('a button in a mark cannot leave the site', () => {
    for (const href of ['https://evil.test', '//evil.test', 'javascript:alert(1)']) {
      const blocks = parseBlocks(`:::end\nBye.\n[Go](${href})\n:::`)
      expect(blocks.some((b) => b.type === 'end')).toBe(false)
      expect(JSON.stringify(blocks)).toContain('Bye.')
    }
  })

  it.each([
    ['misspelled', ':::sumary\n- Keep me\n:::'],
    ['unclosed', ':::summary\n- Keep me'],
    ['the wrong shape', ':::columns\n### Only one\n- Keep me\n:::'],
    ['not a list', ':::lines\nKeep me\n:::'],
  ])('a mark that is %s shows its text and no colons', (_, body) => {
    expect(textOf(body)).toContain('Keep me')
    expect(textOf(body)).not.toContain(':::')
  })

  it('reads the \\r\\n line ends the admin form saves', () => {
    const body = 'One.\r\n\r\n:::summary\r\n- A\r\n- B\r\n:::\r\n\r\nTwo.'
    expect(parseBlocks(body)).toEqual(parseBlocks(body.replace(/\r\n/g, '\n')))
    expect(firstPullQuote(':::pull\r\nBoth.\r\n:::')).toBe('Both.')
  })

  it('takes an empty body', () => {
    for (const b of [null, undefined, '', ' \n\n ']) expect(parseBlocks(b)).toEqual([])
  })
})

describe('the photo layout is opt-in', () => {
  const story = '## First Part\n\nWords.\n\n## First Part\n\nMore.'

  it('stays off without a :::summary', () => {
    expect(featureArticle(splitStory(parseBlocks(story)))).toBeNull()
  })

  it('lifts the takeaways, jump labels and end band out of the text', () => {
    const f = featureArticle(
      splitStory(
        parseBlocks(
          `:::summary\n- One\n:::\n\n:::jump\n- Start\n:::\n\n${story}\n\n:::end\nBye.\n[Go](/discover)\n:::`
        )
      )
    )
    expect(f?.summary).toEqual(['One'])
    expect(f?.end).toEqual({ heading: 'Bye.', label: 'Go', href: '/discover' })
    const named = f?.sections.filter((s) => s.heading !== null)
    expect(named?.map((s) => s.label)).toEqual(['Start', 'First Part'])
    expect(f?.sections.flatMap((s) => s.blocks).every((b) => b.type === 'para')).toBe(true)
    const ids = f?.sections.map((s) => s.id) ?? []
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('makes tidy link names', () => {
    expect(slugify('What Pictures Can’t Show')).toBe('what-pictures-cant-show')
    expect(slugify('!!!')).toBe('section')
  })
})

describe('the reviews guide in the seed', () => {
  const seed = readFileSync('scripts/seed-editorial-launch.ts', 'utf8')
  const guide = seed.slice(
    seed.indexOf("slug: 'reviews-that-do-real-work'"),
    seed.indexOf("title: 'Start Here: Your First Week as an Owner'")
  )
  const bodies = [...guide.matchAll(/body: `([^`]*)`/g)].map((m) => m[1] ?? '')
  const parsed = bodies.map(parseBlocks)

  it('has eight sections, each with its own jump label, and an end band', () => {
    expect(bodies).toHaveLength(8)
    const f = featureArticle(parsed.map((blocks, i) => ({ heading: `Section ${i}`, blocks })))
    expect(f?.summary).toHaveLength(3)
    expect(f?.sections.map((s) => s.label).filter((l) => !l?.startsWith('Section'))).toHaveLength(8)
    expect(f?.end?.href).toBe('/discover')
  })

  it('leaves no mark showing as text', () => {
    for (const body of bodies) expect(html(body)).not.toMatch(/:::|!\[|\]\(|\*\*|\{\d/)
  })

  it('uses only pictures that exist, with alt text', () => {
    const srcs = [...guide.matchAll(/!\[([^\]]*)\]\((\S+?)(?=[\s)])/g)]
    expect(srcs.length).toBeGreaterThan(5)
    for (const [, , src] of srcs) expect(existsSync(`public${src}`)).toBe(true)
    const photos = parsed.flat().flatMap((b) => {
      if (b.type === 'photos') return b.photos
      return b.type === 'screen' ? [b.photo] : []
    })
    for (const p of photos) expect(p.alt).not.toBe('')
  })
})

describe('product pictures', () => {
  it.each(Object.entries(SCREEN_SIZE))('%s is the size we say it is', async (src, [w, h]) => {
    const m = await sharp(`public${src}`).metadata()
    expect([m.width, m.height]).toEqual([w, h])
  })
})
