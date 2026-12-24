import Link from 'next/link'
import type { ReactNode } from 'react'

import { parseInline, type InlineToken } from '@/lib/editorial/inline'

const inlineLink =
  'text-amber underline underline-offset-4 decoration-amber/40 hover:decoration-amber transition-colors'

/** Wrap a token in <strong> / <em> when the body marked it `**bold**` / `*italic*` (ticket 471). */
function styled(t: InlineToken, node: ReactNode, key: number): ReactNode {
  if (t.bold)
    return (
      <strong key={key} className="font-semibold">
        {node}
      </strong>
    )
  if (t.italic) return <em key={key}>{node}</em>
  return node
}

/** Text with `[text](href)` links, bold and italics. Unsafe hrefs render as their text only (lib/editorial/inline.ts). */
export function Inline({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((t, i) => {
        const plain = !t.bold && !t.italic
        const key = plain ? i : undefined
        let node: ReactNode
        if (t.type === 'text') node = <span key={key}>{t.text}</span>
        else if (t.kind === 'internal') {
          node = (
            <Link key={key} href={t.href} className={inlineLink}>
              {t.text}
            </Link>
          )
        } else {
          node = (
            <a key={key} href={t.href} rel="noopener noreferrer" className={inlineLink}>
              {t.text}
            </a>
          )
        }
        return styled(t, node, i)
      })}
    </>
  )
}

/** Lines of one paragraph or quote, one per row. */
export function InlineLines({ lines }: { lines: string[] }) {
  return (
    <>
      {lines.map((line, j) => (
        <span key={j}>
          <Inline text={line} />
          {j < lines.length - 1 && <br />}
        </span>
      ))}
    </>
  )
}
