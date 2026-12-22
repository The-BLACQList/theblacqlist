import type { ReactNode } from 'react'

/**
 * Ticket 429: the small parts the admin content forms share.
 */

/** A hint, note or time under a label (rules 6 and 25). */
export const NEW_HINT = 'look-new:font-body look-new:text-sm look-new:text-charcoal'
/** The example moves from the placeholder to the hint (rule 25). */
export const NEW_NO_EXAMPLE = 'look-new:placeholder:text-transparent'
/** A tick box or radio in ink, not gold (rule 8). */
export const NEW_TICK = 'look-new:size-5 look-new:shrink-0 look-new:accent-ink'

/** Marks a field that can stay empty; nothing marks the ones that cannot. */
export function OptionalMark() {
  return <span className="font-normal text-charcoal"> · Optional</span>
}

/** The hint under a label. `example` is what the placeholder said. */
export function FormHint({
  id,
  text,
  example,
}: {
  id: string
  text?: string
  example?: string
}) {
  const words = [text, example ? `Example: ${example}` : null].filter(Boolean).join(' ')
  return (
    <div id={id}>
      {words ? (
        <p className="hidden font-body text-sm text-charcoal look-new:mb-1.5 look-new:block">
          {words}
        </p>
      ) : null}
    </div>
  )
}

/**
 * A label for a field that also has an aria-label. The
 * field keeps its aria-label, which starts with the same words (rule 19).
 */
export function NewLabel({
  htmlFor,
  optional = false,
  children,
}: {
  htmlFor: string
  optional?: boolean
  children: ReactNode
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1 hidden font-subhead text-base font-semibold text-ink look-new:block"
    >
      {children}
      {optional ? <OptionalMark /> : null}
    </label>
  )
}

/** Holds a label and its field. */
export const NEW_SLOT = 'contents look-new:block look-new:min-w-0'
/** A box inside a panel: the card's line, no second ground (rule 8). */
export const NEW_INNER = 'look-new:rounded-xl look-new:border-[#E7E6EB] look-new:bg-white'
