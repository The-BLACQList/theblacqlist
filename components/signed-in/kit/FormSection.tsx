import type { ReactNode } from 'react'
import { CircleAlert, CircleCheck, Circle } from 'lucide-react'

import { FOCUS_RING } from '@/components/account/refresh/look'

/**
 * Ticket 417, build rules 25 to 31: the form parts. New look only; a page
 * moves its form onto them inside its flagged branch.
 *
 *   25. Hints are text under the label, never placeholders.
 *   26. The few optional fields say "Optional".
 *   27. One error style: a 2px #9E2A2A border, an icon and text under the
 *       field tied by aria-describedby, aria-invalid, and on submit a summary
 *       at the top with role="alert" that links to each field.
 *   28. Toggles: Switch.tsx.
 *   29. Checklists say Done or Missing in words, in ink.
 *   30. "More Options": Disclosure.tsx.
 *   31. Every field has a programmatic name: Field always renders a <label>.
 */

/** A titled group of fields in one card. The title is the in-card section title. */
export function FormSection({
  id,
  title,
  sub,
  children,
}: {
  id: string
  title: string
  sub?: ReactNode
  children: ReactNode
}) {
  return (
    <section
      aria-labelledby={`${id}-title`}
      data-kit="form-section"
      className="grid gap-5 rounded-2xl border border-[#E7E6EB] bg-white p-5 md:p-6"
    >
      <div className="grid gap-1">
        <h2
          id={`${id}-title`}
          className="font-headline text-[20px] font-medium leading-[1.25] tracking-normal text-ink"
        >
          {title}
        </h2>
        {sub && <p className="font-body text-base text-charcoal">{sub}</p>}
      </div>
      {children}
    </section>
  )
}

/** The input look: 48px, 12px corners, an Edge border (3:1), Danger at 2px on error. */
export function fieldClass(invalid: boolean, multiline = false): string {
  return `w-full min-w-0 rounded-xl bg-white px-3.5 font-body text-base text-ink ${
    multiline ? 'min-h-28 py-3' : 'min-h-12'
  } ${invalid ? 'border-2 border-[#9E2A2A]' : 'border border-[#85838A]'} ${FOCUS_RING}`
}

export interface FieldProps {
  id: string
  'aria-describedby'?: string
  'aria-invalid'?: true
}

/**
 * One field: label, hint under it, the control, and its error under that. The
 * control comes from a render function that receives the id and the aria
 * wiring, so any input, select or textarea can be used.
 */
export function Field({
  id,
  label,
  hint,
  optional = false,
  error,
  children,
}: {
  id: string
  label: string
  hint?: string
  optional?: boolean
  error?: string
  children: (props: FieldProps) => ReactNode
}) {
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined
  return (
    <div data-kit="field" data-invalid={error ? 'true' : undefined} className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="font-subhead text-base font-semibold text-ink">
        {label}
        {optional && <span className="font-normal text-charcoal"> · Optional</span>}
      </label>
      {hint && (
        <p id={hintId} className="font-subhead text-sm text-charcoal">
          {hint}
        </p>
      )}
      {children({ id, 'aria-describedby': describedBy, ...(error ? { 'aria-invalid': true as const } : {}) })}
      {error && (
        <p id={errorId} className="flex items-start gap-1.5 font-subhead text-sm text-[#9E2A2A]">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  )
}

/** "1 Thing to Fix", "3 Things to Fix" */
export function fixCount(n: number): string {
  return `${n} ${n === 1 ? 'Thing' : 'Things'} to Fix`
}

/**
 * Shown at the top on submit when a field is wrong. role="alert" announces it;
 * each line links to its field. The page moves focus here after a failed submit.
 */
export function ErrorSummary({ id = 'form-errors', errors }: { id?: string; errors: { id: string; message: string }[] }) {
  if (!errors.length) return null
  return (
    <div
      id={id}
      role="alert"
      tabIndex={-1}
      data-kit="error-summary"
      className={`grid gap-2 rounded-xl border-2 border-[#9E2A2A] bg-white p-4 md:p-5 ${FOCUS_RING}`}
    >
      <h2 className="flex items-center gap-2 font-headline text-[20px] font-medium leading-[1.25] tracking-normal text-ink">
        <CircleAlert className="size-5 shrink-0 text-[#9E2A2A]" aria-hidden="true" />
        {fixCount(errors.length)}
      </h2>
      <ul className="m-0 grid list-none gap-1 p-0">
        {errors.map((e) => (
          <li key={e.id}>
            <a
              href={`#${e.id}`}
              className={`inline-flex min-h-11 items-center font-subhead text-base font-semibold text-amber underline underline-offset-4 ${FOCUS_RING}`}
            >
              {e.message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Rule 29: Done or Missing in words, in ink. Never the Approved pill. */
export function Checklist({ label, items }: { label: string; items: { label: string; done: boolean }[] }) {
  return (
    <ul aria-label={label} data-kit="checklist" className="m-0 grid list-none gap-1 p-0">
      {items.map((i) => (
        <li key={i.label} className="flex min-h-8 items-center gap-2.5 font-subhead text-base text-ink">
          {i.done ? (
            <CircleCheck className="size-4 shrink-0 fill-ink text-white" aria-hidden="true" />
          ) : (
            <Circle className="size-4 shrink-0 text-[#85838A]" aria-hidden="true" />
          )}
          <span className="min-w-0 flex-1">{i.label}</span>
          <span className="font-subhead text-sm font-semibold text-ink">{i.done ? 'Done' : 'Missing'}</span>
        </li>
      ))}
    </ul>
  )
}
