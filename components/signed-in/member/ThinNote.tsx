import Link from 'next/link'

import { TEXT_LINK } from './look'

/**
 * Ticket 419, rule 39 (Thin): under a list with one item, one plain line and
 * one link to add the next ("One review so far. Review Another Place").
 */
export function ThinNote({ text, href, label }: { text: string; href: string; label: string }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 font-body text-base text-charcoal" data-testid="thin-note">
      {text}
      <Link href={href} className={TEXT_LINK}>
        {label}
      </Link>
    </p>
  )
}
