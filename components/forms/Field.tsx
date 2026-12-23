import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

// The shared field kit (seller walk feedback, 2026-12-15): every form marks
// each field Required or Optional in words, never by colour or a lone "*".
// The tags are aria-hidden so a field's accessible name stays its label
// (getByLabel('Page', { exact: true }) still matches); the input itself
// carries `required` for screen readers.

export const labelCls = 'font-subhead text-sm font-semibold text-brand-black'
export const hintCls = 'text-xs font-subhead text-charcoal-soft'
export const errCls = 'text-xs font-subhead text-red-700 mt-0.5'

export function inputCls(invalid: boolean): string {
  return cn(
    'h-11 w-full rounded-lg border bg-white font-subhead text-sm text-brand-black px-3',
    'placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-brand-black/20 focus:border-brand-black',
    invalid ? 'border-red-400' : 'border-charcoal/30'
  )
}

/** A gold "Required" tag to put after a label. */
export function RequiredTag({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-field-tag="required"
      className={cn(
        'ml-1.5 inline-flex items-center rounded-full bg-amber-gold/25 px-2 py-0.5 align-middle font-subhead text-[11px] font-bold leading-none tracking-wide text-amber',
        className
      )}
    >
      Required
    </span>
  )
}

/**
 * A quiet "Optional" tag to put after a label. `surface="kit"` is the signed-in
 * one (rule 28): " · Optional" at the label's size. Kit forms mark only what is
 * optional, so they leave RequiredTag and RequiredNote out.
 */
export function OptionalTag({
  className,
  surface = 'form',
}: {
  className?: string
  surface?: 'form' | 'kit'
}) {
  return (
    <span
      aria-hidden="true"
      data-field-tag="optional"
      className={cn(
        'font-subhead font-normal',
        surface === 'kit'
          ? "ml-1 align-baseline text-base text-charcoal before:content-['·_']"
          : 'ml-1.5 align-middle text-[11px] text-charcoal-faint',
        className
      )}
    >
      Optional
    </span>
  )
}

/** Required, Optional, or nothing, from one prop. */
export function FieldTag({ need }: { need?: 'required' | 'optional' }) {
  if (need === 'required') return <RequiredTag />
  if (need === 'optional') return <OptionalTag />
  return null
}

/** The one line that opens a form, so the tags make sense at a glance. */
export function RequiredNote({ className }: { className?: string }) {
  return (
    <p className={cn('font-body text-xs text-charcoal-soft', className)}>
      Fields marked <RequiredTag className="ml-0" /> must be filled in. The rest can wait.
    </p>
  )
}

interface Props {
  id: string
  label: string
  required?: boolean
  /** Shows the "Optional" tag. Ignored when `required` is set. */
  optional?: boolean
  /** Extra words after the tag, such as "Shown on Your Page". */
  optionalNote?: string
  hint?: string
  error?: string
  children: (a: { describedBy: string | undefined; invalid: boolean }) => ReactNode
  className?: string
}

/** A visible label with its tag, an optional hint, and an inline error linked with aria-describedby. */
export function Field({ id, label, required, optional, optionalNote, hint, error, children, className }: Props) {
  const hintId = hint ? `${id}-hint` : undefined
  const errId = error ? `${id}-error` : undefined
  const describedBy = [hintId, errId].filter(Boolean).join(' ') || undefined
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label htmlFor={id} className={labelCls}>
        {label}
        <FieldTag need={required ? 'required' : optional ? 'optional' : undefined} />
        {optionalNote && <span className="ml-1 font-normal text-charcoal-soft text-xs">{optionalNote}</span>}
      </label>
      {children({ describedBy, invalid: Boolean(error) })}
      {hint && (
        <p id={hintId} className={hintCls}>
          {hint}
        </p>
      )}
      {error && (
        <p id={errId} className={errCls}>
          {error}
        </p>
      )}
    </div>
  )
}
