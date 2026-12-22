import { Fragment } from 'react'

import { agreementBlocks, inlineParts } from '@/lib/marketplace/sellerAgreementSource'

// Ticket 224: the Seller Agreement on /dashboard/sell, in a scroll box. The
// text is the draft from docs/blacqlist/legal/marketplace/seller-agreement.md
// until counsel's reviewed text replaces it (ticket 229).

function Inline({ text }: { text: string }) {
  return (
    <>
      {inlineParts(text).map((p, i) => {
        if (p.kind === 'bold') return <strong key={i} className="font-semibold text-brand-black">{p.text}</strong>
        if (p.kind === 'code') return <code key={i} className="rounded bg-charcoal/5 px-1 text-[0.85em]">{p.text}</code>
        if (p.kind === 'note' || p.kind === 'blank')
          return (
            <span
              key={i}
              className="mx-0.5 inline-flex rounded-full bg-charcoal/10 px-2 py-0.5 align-middle font-subhead text-[11px] font-semibold text-charcoal-soft look-new:text-[12px] look-new:text-charcoal"
              title={p.text}
              data-draft-note={p.kind}
            >
              {p.kind === 'note' ? 'Draft Note' : 'To Be Filled'}
            </span>
          )
        return <Fragment key={i}>{p.text}</Fragment>
      })}
    </>
  )
}

export function AgreementText({ markdown }: { markdown: string }) {
  return (
    <div
      className="max-h-80 overflow-y-auto rounded-lg border border-charcoal/10 bg-white p-4 space-y-3 font-body text-sm leading-relaxed text-charcoal look-new:rounded-xl look-new:border-[#85838A] look-new:text-base look-new:leading-normal"
      tabIndex={0}
      aria-label="Seller Agreement Text"
      data-testid="seller-agreement-text"
    >
      {agreementBlocks(markdown).map((b, i) => {
        if (b.kind === 'heading')
          return (
            <h3 key={i} className="pt-2 font-subhead text-sm font-bold text-brand-black look-new:text-base look-new:font-semibold">
              <Inline text={b.text} />
            </h3>
          )
        if (b.kind === 'list') {
          const List = b.ordered ? 'ol' : 'ul'
          return (
            <List key={i} className={`${b.ordered ? 'list-decimal' : 'list-disc'} space-y-1 pl-5`}>
              {b.items.map((item, j) => (
                <li key={j}>
                  <Inline text={item} />
                </li>
              ))}
            </List>
          )
        }
        return (
          <p key={i}>
            <Inline text={b.text} />
          </p>
        )
      })}
    </div>
  )
}
