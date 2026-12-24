// Layout marks for editorial bodies (ticket 477, board v3.1 "Magazine-Led
// Blend"). A body is still plain text split on blank lines. On top of that:
//
//   ![alt](/images/editorial/x.webp "caption")   a photo; two lines = a pair
//   :::summary   - takeaway                      01/02/03 strip, top of the page
//   :::jump      - Label                         "In This Guide", one per section
//   :::compare   ### Label / lead / > quote / note     one or two sides
//   :::tip       ### Label (optional) / text
//   :::pull      text                            the one oversized quote
//   :::questions - question                      two ruled columns
//   :::lines     - line                          large lines
//   :::columns   ### Heading / - item            two ruled lists
//   :::screen    ![..](desktop "caption") / ![](phone) / notes or steps / link
//   :::end       heading / [Button](/path)       the dark band at the end
//   ---                                          extra space before what follows
//
// Each `:::name` closes with a line of `:::`. Nothing an admin types is ever
// lost: a mark that is misspelled, unclosed or empty shows its text as normal
// paragraphs, and an image path outside public/images/editorial shows its alt
// text and no image. The same goes for its hrefs (`classifyHref`).

import { EDITORIAL_PATH } from '@/lib/editorial/cover'
import { classifyHref, isBulletList, quoteLines } from '@/lib/editorial/inline'

export interface Photo {
  src: string
  alt: string
  caption: string | null
}

export interface CompareSide {
  label: string
  /** A plain line before the quote: "And then there’s this." */
  lead: string | null
  /** 1–5 from the quote's ⭐ line, or null when it has none. */
  stars: number | null
  quote: string
  note: string | null
}

export interface ScreenNote {
  title: string
  text: string
  /** Where the number sits on the picture, in percent from its top. */
  top: number
  phoneTop: number
}

export interface EndBand {
  heading: string
  label: string
  href: string
}

export type Block =
  | { type: 'h2' | 'h3'; text: string }
  | { type: 'quote'; lines: string[] }
  | { type: 'list'; items: string[] }
  | { type: 'para'; lines: string[] }
  | { type: 'space' }
  | { type: 'photos'; photos: Photo[] }
  | { type: 'summary'; items: string[] }
  | { type: 'jump'; items: string[] }
  | { type: 'questions'; items: string[] }
  | { type: 'lines'; items: string[] }
  | { type: 'compare'; sides: CompareSide[] }
  | { type: 'tip'; label: string; text: string }
  | { type: 'pull'; text: string }
  | { type: 'columns'; columns: { heading: string; items: string[] }[] }
  | {
      type: 'screen'
      photo: Photo
      phone: Photo | null
      notes: ScreenNote[]
      steps: string[]
      link: { label: string; href: string } | null
    }
  | ({ type: 'end' } & EndBand)

const FENCE = /^:::([a-z]+)[ \t]*\n([\s\S]*?)\n:::[ \t]*$/gm
const STRAY_MARK = /^:::[a-z]*[ \t]*$/gm
const IMAGE = /^!\[([^\]\n]*)\]\(([^)\s]+)(?:\s+"([^"\n]*)")?\)$/
const LINK_LINE = /^\[([^\]\n]+)\]\(([^)\s]+)\)$/
const NOTE_HEAD = /^(.*?)\s*\{\s*([\d.]+)(?:\s+([\d.]+))?\s*\}$/
const STAR_LINE = /^(?:⭐\uFE0F?\s*){1,5}$/

const linesOf = (text: string) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

/** 1–5 when the line is only ⭐s, else null. */
export function starCount(line: string | undefined): number | null {
  if (!line || !STAR_LINE.test(line)) return null
  return [...line].filter((c) => c === '⭐').length
}

function photoLine(line: string): Photo | null {
  const m = IMAGE.exec(line)
  if (!m || !EDITORIAL_PATH.test(m[2] ?? '')) return null
  return { alt: m[1] ?? '', src: m[2] ?? '', caption: m[3]?.trim() || null }
}

function listItems(text: string): string[] | null {
  return isBulletList(text) ? linesOf(text).map((l) => l.slice(2).trim()) : null
}

/** An internal link line, or null. Buttons in the marks never leave the site. */
function linkLine(line: string | undefined): { label: string; href: string } | null {
  const m = LINK_LINE.exec(line ?? '')
  if (!m || classifyHref(m[2] ?? '') !== 'internal') return null
  return { label: m[1] ?? '', href: m[2] ?? '' }
}

/** Split lines at each `### ` heading. Lines before the first are dropped into `before`. */
function byHeading(lines: string[]) {
  const before: string[] = []
  const groups: { heading: string; lines: string[] }[] = []
  for (const line of lines) {
    if (line.startsWith('### ')) groups.push({ heading: line.slice(4).trim(), lines: [] })
    else (groups.at(-1)?.lines ?? before).push(line)
  }
  return { before, groups }
}

function compareSide(g: { heading: string; lines: string[] }): CompareSide | null {
  const first = g.lines.findIndex((l) => l.startsWith('>'))
  if (first < 0) return null
  const last = g.lines.findLastIndex((l) => l.startsWith('>'))
  const quoted = quoteLines(g.lines.slice(first, last + 1).join('\n'))
  const stars = starCount(quoted[0])
  const quote = (stars ? quoted.slice(1) : quoted).join(' ')
  if (!quote) return null
  return {
    label: g.heading,
    lead: g.lines.slice(0, first).join(' ') || null,
    stars,
    quote,
    note: g.lines.slice(last + 1).join(' ') || null,
  }
}

const percent = (s: string | undefined) => Math.min(100, Math.max(0, Number(s) || 0))

function screen(lines: string[]): Block | null {
  const photo = photoLine(lines[0] ?? '')
  if (!photo) return null
  const phone = photoLine(lines[1] ?? '')
  const rest = lines.slice(phone ? 2 : 1)
  const link = linkLine(rest.at(-1))
  if (link) rest.pop()
  const { before, groups } = byHeading(rest)
  const steps = before.length > 0 ? listItems(before.join('\n')) : []
  if (!steps) return null
  const notes = groups.map((g) => {
    const m = NOTE_HEAD.exec(g.heading)
    return {
      title: m?.[1] ?? g.heading,
      text: g.lines.join(' '),
      top: percent(m?.[2]),
      phoneTop: percent(m?.[3] ?? m?.[2]),
    }
  })
  return { type: 'screen', photo, phone, notes, steps, link }
}

/** One `:::name` mark, or null when its contents do not fit the name. */
function fence(name: string, inner: string): Block | null {
  const lines = linesOf(inner)
  if (lines.length === 0) return null
  switch (name) {
    case 'summary':
    case 'jump':
    case 'questions':
    case 'lines': {
      const items = listItems(inner)
      return items && { type: name, items }
    }
    case 'pull':
      return { type: 'pull', text: lines.join(' ') }
    case 'tip': {
      const label = lines[0]?.startsWith('### ') ? lines.shift()?.slice(4).trim() : null
      return lines.length > 0
        ? { type: 'tip', label: label || 'Try This', text: lines.join(' ') }
        : null
    }
    case 'compare': {
      const { before, groups } = byHeading(lines)
      const sides = groups.map(compareSide)
      if (before.length > 0 || sides.length < 1 || sides.length > 2) return null
      return sides.every((s) => s !== null) ? { type: 'compare', sides } : null
    }
    case 'columns': {
      const { before, groups } = byHeading(lines)
      if (before.length > 0 || groups.length !== 2) return null
      const columns = groups.map((g) => ({
        heading: g.heading,
        items: listItems(g.lines.join('\n')),
      }))
      return columns.every((c): c is { heading: string; items: string[] } => c.items !== null)
        ? { type: 'columns', columns }
        : null
    }
    case 'screen':
      return screen(lines)
    case 'end': {
      const link = linkLine(lines[1])
      return lines.length === 2 && link && lines[0]
        ? { type: 'end', heading: lines[0], ...link }
        : null
    }
    default:
      return null
  }
}

function paragraph(para: string): Block {
  if (para.startsWith('### ')) return { type: 'h3', text: para.slice(4) }
  if (para.startsWith('## ')) return { type: 'h2', text: para.slice(3) }
  if (para.startsWith('> ')) return { type: 'quote', lines: quoteLines(para) }
  if (para === '---') return { type: 'space' }
  if (isBulletList(para)) return { type: 'list', items: linesOf(para).map((l) => l.slice(2)) }
  const lines = linesOf(para)
  const photos = lines.map(photoLine)
  if (photos.length <= 2 && photos.every((p) => p !== null)) return { type: 'photos', photos }
  // An image we will not show leaves its alt text behind, never its path.
  const shown = lines.map((l) => IMAGE.exec(l)?.[1] ?? l).filter(Boolean)
  return { type: 'para', lines: shown }
}

function paragraphs(text: string): Block[] {
  return text
    .replace(STRAY_MARK, '')
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map(paragraph)
    .filter((b) => b.type !== 'para' || b.lines.length > 0)
}

export function parseBlocks(body: string | null | undefined): Block[] {
  // A body saved from the admin form arrives with \r\n line ends.
  const text = (body ?? '').replace(/\r\n?/g, '\n')
  const blocks: Block[] = []
  let last = 0
  for (const m of text.matchAll(FENCE)) {
    blocks.push(...paragraphs(text.slice(last, m.index)))
    const made = fence(m[1] ?? '', m[2] ?? '')
    blocks.push(...(made ? [made] : paragraphs(m[2] ?? '')))
    last = m.index + m[0].length
  }
  blocks.push(...paragraphs(text.slice(last)))
  return blocks
}

export interface ArticleSection {
  id: string
  heading: string | null
  /** The short name in "In This Guide". */
  label: string | null
  blocks: Block[]
}

export interface FeatureArticle {
  summary: string[]
  sections: ArticleSection[]
  end: EndBand | null
}

export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[’']/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'section'
  )
}

/** A story is one body: each `## ` heading starts a section. */
export function splitStory(blocks: Block[]): { heading: string | null; blocks: Block[] }[] {
  const out: { heading: string | null; blocks: Block[] }[] = [{ heading: null, blocks: [] }]
  for (const b of blocks) {
    if (b.type === 'h2') out.push({ heading: b.text, blocks: [] })
    else out.at(-1)?.blocks.push(b)
  }
  return out.filter((s) => s.heading !== null || s.blocks.length > 0)
}

/**
 * The photo-cover layout for a guide or story, or null when nothing in it has a
 * `:::summary`, which is what turns the layout on. The takeaways, jump labels
 * and end band are lifted out of the text to where the page shows them.
 */
export function featureArticle(
  parts: { heading: string | null; blocks: Block[] }[]
): FeatureArticle | null {
  const all = parts.flatMap((p) => p.blocks)
  const summary = all.find((b) => b.type === 'summary')
  if (!summary) return null
  const jump = all.find((b) => b.type === 'jump')
  const end = all.find((b) => b.type === 'end')
  const used = new Set<string>()
  let named = 0
  const sections = parts.map((p) => {
    const label = p.heading === null ? null : (jump?.items[named++] ?? p.heading)
    const base = slugify(label ?? 'intro')
    let id = base
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`
    used.add(id)
    return {
      id,
      heading: p.heading,
      label,
      blocks: p.blocks.filter((b) => !['summary', 'jump', 'end'].includes(b.type)),
    }
  })
  return {
    summary: summary.items,
    sections,
    end: end ? { heading: end.heading, label: end.label, href: end.href } : null,
  }
}
