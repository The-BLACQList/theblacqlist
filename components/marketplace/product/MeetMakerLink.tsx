'use client'

import { countClick } from './countClick'
import { HERO_COPY } from './copy'

// Ticket 217: a directory item's Meet the Maker opens the brand's own site,
// as is, in a new tab, and counts the tap.

export function MeetMakerLink({ productId, url }: { productId: string; url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => countClick({ productId, ctaType: 'meet-maker', url })}
      className="rounded-sm font-semibold text-brand-black underline underline-offset-2 hover:text-amber focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
    >
      {HERO_COPY.meetMaker}
    </a>
  )
}
