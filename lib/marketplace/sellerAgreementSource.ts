// Ticket 224: where the Seller Agreement text on /dashboard/sell comes from.
//
// The agreement lives in docs/blacqlist/legal/marketplace/seller-agreement.md,
// which counsel reviews. The page shows its "## Agreement" section, as a
// draft, until the reviewed text replaces it at go-live (ticket 229).
// lib/marketplace/sellerAgreementText.ts holds a copy, made by
// scripts/marketplace/gen-seller-agreement.ts, because docs/ is not in the
// deployed bundle. tests/seller-payments-224.test.ts fails when the copy
// and the doc drift apart.
//
// Pure: no fs, so the test and the script can share it.

/** The contracting party (ticket 301, Georgia SOS). */
const PLACEHOLDERS: Record<string, string> = {
  '{Legal entity name}': 'BLACQList, LLC',
  '{State of formation}': 'Georgia',
}

export interface SellerAgreementSource {
  /** What we record on acceptance: "draft-" plus the doc's Last updated date. */
  version: string
  /** The Agreement section, from its first numbered heading to Review notes. */
  markdown: string
}

export function extractSellerAgreement(doc: string): SellerAgreementSource {
  const updated = /^\*\*Last updated:\*\*\s*(\d{4}-\d{2}-\d{2})/m.exec(doc)
  if (!updated) throw new Error('seller-agreement.md has no "Last updated" line')
  const start = doc.indexOf('\n## Agreement\n')
  const end = doc.indexOf('\n## Review notes')
  if (start < 0 || end < start) throw new Error('seller-agreement.md has no Agreement section')
  let markdown = doc.slice(start + '\n## Agreement\n'.length, end).trim()
  // Drop a trailing rule before the next section.
  markdown = markdown.replace(/\n-{3,}\s*$/, '').trim()
  for (const [from, to] of Object.entries(PLACEHOLDERS)) markdown = markdown.split(from).join(to)
  return { version: `draft-${updated[1]}`, markdown }
}

// ─── Showing it ──────────────────────────────────────────────────────────────
// The agreement uses a small slice of Markdown: ### headings, paragraphs,
// "- " bullets, **bold** and `code`. A `[Needs professional review]` or
// `[Assumption]` tag is a note for counsel; the page shows it as a muted
// Draft Note pill. A `{Placeholder: ...}` span is a blank counsel fills; the
// page shows it as a To Be Filled pill, with the text on hover.

export type AgreementBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; items: string[]; ordered?: boolean }

export function agreementBlocks(markdown: string): AgreementBlock[] {
  const blocks: AgreementBlock[] = []
  for (const chunk of markdown.split(/\n{2,}/)) {
    const lines = chunk.split('\n').filter((l) => l.trim() !== '')
    if (lines.length === 0) continue
    const heading = /^#{2,4}\s+(.*)$/.exec(lines[0]!)
    if (heading && lines.length === 1) {
      blocks.push({ kind: 'heading', text: heading[1]!.trim() })
    } else if (lines.every((l) => /^\s*-\s+/.test(l))) {
      blocks.push({ kind: 'list', items: lines.map((l) => l.replace(/^\s*-\s+/, '').trim()) })
    } else if (lines.every((l) => /^\s*\d+\.\s+/.test(l))) {
      blocks.push({ kind: 'list', ordered: true, items: lines.map((l) => l.replace(/^\s*\d+\.\s+/, '').trim()) })
    } else {
      blocks.push({ kind: 'paragraph', text: lines.map((l) => l.trim()).join(' ') })
    }
  }
  return blocks
}

export type InlinePart =
  | { kind: 'text'; text: string }
  | { kind: 'bold'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'note'; text: string }
  | { kind: 'blank'; text: string }

export function inlineParts(text: string): InlinePart[] {
  const parts: InlinePart[] = []
  const re = /\*\*(.+?)\*\*|`([^`]+)`/g
  let at = 0
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > at) parts.push({ kind: 'text', text: text.slice(at, m.index) })
    if (m[1] !== undefined) parts.push({ kind: 'bold', text: m[1] })
    else if (/^\[[^\]]+\]$/.test(m[2]!)) parts.push({ kind: 'note', text: m[2]!.slice(1, -1) })
    else if (/^\{[^}]+\}$/.test(m[2]!)) parts.push({ kind: 'blank', text: m[2]!.slice(1, -1) })
    else parts.push({ kind: 'code', text: m[2]! })
    at = m.index + m[0].length
  }
  if (at < text.length) parts.push({ kind: 'text', text: text.slice(at) })
  return parts
}
