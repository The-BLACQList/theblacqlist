import type { ReactNode } from 'react'

/**
 * Ticket 429: the small parts the admin content forms share.
 */

/** A hint, note or time under a label (rules 6 and 25). */
export const KIT_HINT = 'font-body text-sm text-charcoal'
/** The example moves from the placeholder to the hint (rule 25). */
export const KIT_NO_EXAMPLE = 'placeholder:text-transparent'
/** A tick box or radio in ink, not gold (rule 8). */
export const KIT_TICK = 'size-5 shrink-0 accent-ink'

/** Marks a field that can stay empty; nothing marks the ones that cannot. */
export function OptionalMark() {
  return <span className="font-normal text-charcoal"> · Optional</span>
}

/** The hint under a label. `example` is what the placeholder said. */
export function FormHint({ id, text, example }: { id: string; text?: string; example?: string }) {
  const words = [text, example ? `Example: ${example}` : null].filter(Boolean).join(' ')
  return (
    <div id={id}>
      {words ? <p className="font-body text-sm text-charcoal mb-1.5 block">{words}</p> : null}
    </div>
  )
}

/**
 * A label for a field that also has an aria-label. The
 * field keeps its aria-label, which starts with the same words (rule 19).
 */
export function FieldLabel({
  htmlFor,
  optional = false,
  children,
}: {
  htmlFor: string
  optional?: boolean
  children: ReactNode
}) {
  return (
    <label htmlFor={htmlFor} className="mb-1 font-subhead text-base font-semibold text-ink block">
      {children}
      {optional ? <OptionalMark /> : null}
    </label>
  )
}

/** Holds a label and its field. */
export const KIT_SLOT = 'block min-w-0'
/** A box inside a panel: the card's line, no second ground (rule 8). */
export const KIT_INNER = 'rounded-xl border-[#E7E6EB] bg-white'
