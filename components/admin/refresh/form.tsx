import type { ReactNode } from 'react'

/**
 * Ticket 429: the small parts the admin content forms share, for markup both
 * looks use. Today's classes stay; these take over inside data-look="new".
 */

/** A hint, note or time under a label (rules 6 and 25). */
export const NEW_HINT = 'look-new:font-body look-new:text-sm look-new:text-charcoal'
/** The example moves from the placeholder to the hint (rule 25). */
export const NEW_NO_EXAMPLE = 'look-new:placeholder:text-transparent'
/** A tick box or radio in ink, not gold (rule 8). */
export const NEW_TICK = 'look-new:size-5 look-new:shrink-0 look-new:accent-ink'

/** The star shows in today's look only: the new one marks what is optional. */
export function RequiredStar({ className }: { className?: string }) {
  return (
    <span className="look-new:hidden">
      {' '}
      <span className={className}>*</span>
    </span>
  )
}

/** `today` is the wording the label has now, for a label that already says so. */
export function OptionalMark({ today }: { today?: string }) {
  return (
    <>
      {today ? <span className="look-new:hidden"> {today}</span> : null}
      <span className="hidden font-normal text-charcoal look-new:inline"> · Optional</span>
    </>
  )
}

/** Words that differ between the two looks, side by side. */
export function Words({ today, children }: { today: ReactNode; children: ReactNode }) {
  return (
    <>
      <span className="look-new:hidden">{today}</span>
      <span className="hidden look-new:inline">{children}</span>
    </>
  )
}

/**
 * The hint under a label. `today` is what shows now, `next` the new look's
 * wording when it differs, `example` what the placeholder said.
 */
export function FormHint({
  id,
  today,
  next,
  example,
  className = '',
}: {
  id: string
  today?: string
  next?: string
  example?: string
  className?: string
}) {
  const words = [next ?? today, example ? `Example: ${example}` : null].filter(Boolean).join(' ')
  return (
    <div id={id}>
      {today ? <p className={`${className} look-new:hidden`}>{today}</p> : null}
      {words ? (
        <p className="hidden font-body text-sm text-charcoal look-new:mb-1.5 look-new:block">
          {words}
        </p>
      ) : null}
    </div>
  )
}

/**
 * A label the new look shows where today's field has only a placeholder. The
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

/** Holds a label and its field; in today's look the box is not there at all. */
export const NEW_SLOT = 'contents look-new:block look-new:min-w-0'
/** A box inside a panel: the card's line, no second ground (rule 8). */
export const NEW_INNER = 'look-new:rounded-xl look-new:border-[#E7E6EB] look-new:bg-white'
