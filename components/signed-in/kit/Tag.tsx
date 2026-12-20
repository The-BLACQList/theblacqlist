import type { ReactNode } from 'react'

/**
 * Ticket 417, build rule 36 (U09, T19): a fact is a tag, never a pill. "Ship
 * in 2 Business Days", "Name Matches", "Waiting 5 Days". Ink on the inset
 * grey, no icon, so it never reads as a status. New look only.
 */
export function Tag({ children }: { children: ReactNode }) {
  return (
    <span
      data-kit="tag"
      className="inline-flex h-[26px] shrink-0 items-center whitespace-nowrap rounded-full bg-[#ECEBEF] px-2.5 font-subhead text-[13px] font-medium leading-none text-ink"
    >
      {children}
    </span>
  )
}
