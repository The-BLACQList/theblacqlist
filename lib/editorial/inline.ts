// Inline markdown for editorial bodies: `[text](href)` links, `**bold**` and
// `*italic*` (ticket 471). Emphasis may wrap a link; it never nests.
//
// Story bodies are written by admins, but they are still rendered as public
// HTML, so the href is checked before it becomes a link:
//   - an internal path (`/houston/business/peach-and-rye`) → next/link
//   - an absolute `https:` URL → a plain link with rel="noopener noreferrer"
//   - anything else (`javascript:`, `data:`, `http:`, `//host`) → the link
//     text alone, with no link at all

export type HrefKind = 'internal' | 'external'

/** Emphasis on a token. Absent when the text is plain, so plain tokens keep their old shape. */
export interface InlineStyle {
  bold?: true
  italic?: true
}

export type InlineToken =
  | ({ type: 'text'; text: string } & InlineStyle)
  | ({ type: 'link'; text: string; href: string; kind: HrefKind } & InlineStyle)

const LINK = /\[([^\]\n]+)\]\(([^)\s]+)\)/g

// `**bold**` or `*italic*` on one line. The text inside may not start or end
// with a space, so a lone `*` or `5 * 3 * 2` stays plain text.
const EMPHASIS = /\*\*([^*\s](?:[^*\n]*[^*\s])?)\*\*|\*([^*\s](?:[^*\n]*[^*\s])?)\*/g

export function classifyHref(href: string): HrefKind | null {
  // `//host` and `/\host` are protocol-relative: browsers treat both as
  // another origin, so neither counts as an internal path.
  if (href.startsWith('/')) {
    return href.startsWith('//') || href.startsWith('/\\') ? null : 'internal'
  }
  try {
    return new URL(href).protocol === 'https:' ? 'external' : null
  } catch {
    return null
  }
}

function parseLinks(text: string, style: InlineStyle): InlineToken[] {
  const tokens: InlineToken[] = []
  let last = 0
  for (const match of text.matchAll(LINK)) {
    const [whole, label = '', href = ''] = match
    const start = match.index ?? 0
    if (start > last) tokens.push({ type: 'text', text: text.slice(last, start), ...style })
    const kind = classifyHref(href)
    tokens.push(
      kind
        ? { type: 'link', text: label, href, kind, ...style }
        : { type: 'text', text: label, ...style }
    )
    last = start + whole.length
  }
  if (last < text.length) tokens.push({ type: 'text', text: text.slice(last), ...style })
  return tokens
}

export function parseInline(text: string): InlineToken[] {
  const tokens: InlineToken[] = []
  let last = 0
  for (const match of text.matchAll(EMPHASIS)) {
    const [whole, bold, italic] = match
    const start = match.index ?? 0
    if (start > last) tokens.push(...parseLinks(text.slice(last, start), {}))
    tokens.push(
      ...parseLinks(bold ?? italic ?? '', bold !== undefined ? { bold: true } : { italic: true })
    )
    last = start + whole.length
  }
  if (last < text.length) tokens.push(...parseLinks(text.slice(last), {}))
  return tokens
}

/** The text with link markup removed, for places that render plain text. */
export function stripInline(text: string): string {
  return parseInline(text)
    .map((t) => t.text)
    .join('')
}

/** Every href in the text that passes `classifyHref`, in order. */
export function inlineHrefs(text: string): { href: string; kind: HrefKind }[] {
  return parseInline(text).flatMap((t) =>
    t.type === 'link' ? [{ href: t.href, kind: t.kind }] : []
  )
}

/**
 * The lines of a `> ` blockquote paragraph, each without its `>` marker. A
 * quote can run over several lines (a star rating, then the words).
 */
export function quoteLines(para: string): string[] {
  return para
    .split('\n')
    .map((line) => line.trim().replace(/^>\s?/, '').trim())
    .filter(Boolean)
}

/** True when every line of the paragraph starts with `- `: a bullet list. */
export function isBulletList(para: string): boolean {
  const lines = para
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  return lines.length > 0 && lines.every((line) => line.startsWith('- '))
}

// Layout marks (`:::name … :::`, lib/editorial/blocks.ts), read here only to find
// the pull quote and to step over the rest.
const MARK = /^:::([a-z]+)[ \t]*\n([\s\S]*?)\n:::[ \t]*$/gm

/**
 * The body's pull quote as plain text, or null: its `:::pull` when it has one,
 * else its first `> ` blockquote. Quotes inside the other layout marks are
 * examples, not pull quotes. Split the same way `EditorialRichTextDisplay`
 * splits paragraphs, so the index shows exactly what the article page renders.
 */
export function firstPullQuote(body: string | null | undefined): string | null {
  const text = (body ?? '').replace(/\r\n?/g, '\n')
  for (const [, name, inner = ''] of text.matchAll(MARK)) {
    const pulled = name === 'pull' ? stripInline(inner.replace(/\s+/g, ' ')).trim() : ''
    if (pulled) return pulled
  }
  for (const para of text.replace(MARK, '\n').split(/\n\n+/)) {
    const p = para.trim()
    if (p.startsWith('> ')) {
      const quote = stripInline(quoteLines(p).join(' ')).trim()
      if (quote) return quote
    }
  }
  return null
}
