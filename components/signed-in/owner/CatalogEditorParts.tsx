'use client'

import Link from 'next/link'
import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useActionState, useEffect, useRef, useState, type HTMLInputTypeAttribute, type ReactNode, type RefObject } from 'react'
import { CircleAlert, Loader2 } from 'lucide-react'

import { Checklist, ErrorSummary, Field, FormSection, fieldClass } from '@/components/signed-in/kit/FormSection'
import { submitKeeping } from '@/components/signed-in/kit/submitKeeping'
import { BTN_PRIMARY, BTN_SECONDARY } from '@/components/signed-in/member/look'

/**
 * Ticket 425 (Signed-In Refresh): what the product and service editors share.
 * Drawn only while FEATURE_SIGNED_IN_REFRESH is on; ProductForm and
 * ServiceForm stay the pages off. Same field names and server actions.
 */

export interface PageOption {
  id: string
  name: string
}

/** The shape every product and service action answers with. */
export type CatalogResult =
  | { success: true; globalSlug?: string; status?: string }
  | { error: string; fieldErrors?: Partial<Record<string, string>> }
  | null

/** The server's wording, matched to this form's field names (W04). Anything else shows as sent. */
const WORDS: Record<string, string> = {
  'Select a listing.': 'Choose the page that sells it.',
  'Image URL must start with https://': 'Start the photo link with https://',
  'Purchase URL must start with https://': 'Start the Shop Now link with https://',
  'Booking URL must start with https://': 'Start the booking link with https://',
}

export function errorWords(message: string): string {
  return WORDS[message] ?? message
}

/**
 * Values, submit and errors for one editor. Values are held here so the
 * checklist can read them live, and submitKeeping holds them through a
 * refused save. `round` counts submits, so More Options can reopen on each one.
 */
export function useCatalogForm<V extends Record<string, string>>({
  initial,
  action,
  listHref,
  fields,
}: {
  initial: V
  action: (prev: CatalogResult, formData: FormData) => Promise<CatalogResult>
  listHref: string
  /** Field names in page order; the summary lists errors in the same order. */
  fields: readonly string[]
}) {
  const router = useRouter()
  const formRef = useRef<HTMLFormElement>(null)
  const summaryRef = useRef<HTMLDivElement>(null)
  const [values, setValues] = useState<V>(initial)

  const [state, formAction, pending] = useActionState(
    async (prev: { result: CatalogResult; round: number }, formData: FormData) => {
      const round = prev.round + 1
      // A number box holding something that is not a number submits as empty,
      // which would save "no price". Say so instead.
      const bad = Array.from(formRef.current?.querySelectorAll<HTMLInputElement>('input[type="number"]') ?? []).filter(
        (el) => el.validity.badInput
      )
      if (bad.length > 0) {
        const fieldErrors = Object.fromEntries(bad.map((el) => [el.name, 'Enter the price as a number, like 24.99.']))
        return { result: { error: 'Please fix the errors below.', fieldErrors }, round }
      }
      return { result: await action(prev.result, formData), round }
    },
    { result: null, round: 0 }
  )

  const { result, round } = state
  const fieldErrors = (result && 'fieldErrors' in result && result.fieldErrors) || {}
  const errorOf = (name: string): string | undefined => {
    const message = fieldErrors[name]
    return message ? errorWords(message) : undefined
  }
  const errors = fields.filter((f) => errorOf(f)).map((f) => ({ id: f, message: errorOf(f)! }))
  const generalError = result && 'error' in result && errors.length === 0 ? result.error : null

  useEffect(() => {
    if (result && 'success' in result && result.success) {
      // The list says plainly whether a new item is live or a draft.
      router.push(('globalSlug' in result ? `${listHref}?created=${result.status}` : `${listHref}?updated=true`) as Route)
      return
    }
    // Rule 27: after a failed submit, focus moves to what went wrong.
    summaryRef.current?.querySelector<HTMLElement>('[role="alert"]')?.focus()
  }, [result, router, listHref])

  return {
    formRef,
    summaryRef,
    formAction,
    pending,
    round,
    values,
    set: (name: keyof V, value: string) => setValues((v) => ({ ...v, [name]: value })),
    errorOf,
    errors,
    generalError,
  }
}

/** The page: sections on the left, the checklist, status and save on the right from 1024px, last on a phone. */
export function EditorLayout({
  formRef,
  summaryRef,
  formAction,
  errors,
  generalError,
  hidden,
  children,
  aside,
}: {
  formRef: RefObject<HTMLFormElement | null>
  summaryRef: RefObject<HTMLDivElement | null>
  formAction: (formData: FormData) => void
  errors: { id: string; message: string }[]
  generalError: string | null
  hidden?: { name: string; value: string }
  children: ReactNode
  aside: ReactNode
}) {
  return (
    <form ref={formRef} onSubmit={submitKeeping(formAction)} noValidate className="grid gap-6" data-testid="catalog-editor">
      {hidden && <input type="hidden" name={hidden.name} value={hidden.value} />}
      <div ref={summaryRef} className="empty:hidden">
        <ErrorSummary errors={errors} />
        {generalError && (
          <p
            role="alert"
            tabIndex={-1}
            className="flex items-start gap-2 rounded-xl border-2 border-[#9E2A2A] bg-white p-4 font-subhead text-base text-ink"
          >
            <CircleAlert className="mt-0.5 size-5 shrink-0 text-[#9E2A2A]" aria-hidden="true" />
            {generalError}
          </p>
        )}
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="grid min-w-0 gap-6">{children}</div>
        <div className="min-w-0 lg:sticky lg:top-24">{aside}</div>
      </div>
    </form>
  )
}

/** Rule 29: Done or Missing, then Status and the page's one Primary. */
export function PublishCard({
  noun,
  items,
  status,
  onStatus,
  statusError,
  editing,
  pending,
  submitLabel,
  listHref,
}: {
  noun: 'product' | 'service'
  items: { label: string; done: boolean }[]
  status: string
  onStatus: (value: string) => void
  statusError?: string
  editing: boolean
  pending: boolean
  submitLabel: string
  listHref: string
}) {
  const done = items.filter((i) => i.done).length
  return (
    <FormSection id="publish" title="Before You Publish" sub={`${done} of ${items.length} done.`}>
      <Checklist label="Before You Publish" items={items} />
      <Field
        id="status"
        label="Status"
        hint={`Active ${noun}s show on your storefront and in the marketplace right away. Drafts stay private.`}
        error={statusError}
      >
        {(p) => (
          <select {...p} name="status" value={status} onChange={(e) => onStatus(e.target.value)} className={fieldClass(Boolean(statusError))}>
            <option value="active">Active</option>
            <option value="draft">Draft</option>
            {editing && <option value="archived">Archived</option>}
          </select>
        )}
      </Field>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className={`${BTN_PRIMARY} disabled:cursor-not-allowed disabled:opacity-60`}>
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {pending ? 'Saving' : submitLabel}
        </button>
        <Link href={listHref as Route} className={BTN_SECONDARY}>
          Cancel
        </Link>
      </div>
    </FormSection>
  )
}

/** W04: "Sold By", never "Listing". */
export function SoldByField({
  pages,
  value,
  onChange,
  error,
}: {
  pages: PageOption[]
  value: string
  onChange: (value: string) => void
  error?: string
}) {
  return (
    <Field id="listing_id" label="Sold By" hint="The page shoppers see it on." error={error}>
      {(p) => (
        <select
          {...p}
          name="listing_id"
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={fieldClass(Boolean(error))}
        >
          <option value="">Choose a Page</option>
          {pages.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      )}
    </Field>
  )
}

/** One text, link, price or long-text field. The id is the field's name, so the summary links to it. */
export function TextField({
  name,
  label,
  hint,
  optional = false,
  value,
  onChange,
  error,
  type = 'text',
  maxLength,
  min,
  rows,
}: {
  name: string
  label: string
  hint?: string
  optional?: boolean
  value: string
  onChange: (value: string) => void
  error?: string
  type?: HTMLInputTypeAttribute
  maxLength?: number
  min?: string
  /** Set for a long-text box. */
  rows?: number
}) {
  const invalid = Boolean(error)
  return (
    <Field id={name} label={label} hint={hint} optional={optional} error={error}>
      {(p) =>
        rows ? (
          <textarea
            {...p}
            name={name}
            rows={rows}
            maxLength={maxLength}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className={`${fieldClass(invalid, true)} resize-y`}
          />
        ) : (
          <input
            {...p}
            name={name}
            type={type}
            maxLength={maxLength}
            required={!optional}
            {...(type === 'number' ? { min, step: '0.01', inputMode: 'decimal' as const } : {})}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className={fieldClass(invalid)}
          />
        )
      }
    </Field>
  )
}

/** A radio group with 44px rows. The first radio's id is the field's name, for the summary link. */
export function ChoiceField({
  name,
  legend,
  options,
  value,
  onChange,
  error,
}: {
  name: string
  legend: string
  options: { value: string; label: string }[]
  value: string
  onChange: (value: string) => void
  error?: string
}) {
  return (
    <fieldset
      className="m-0 grid min-w-0 gap-1 border-0 p-0"
      aria-describedby={error ? `${name}-error` : undefined}
      data-kit="choice-field"
    >
      <legend className="mb-1 font-subhead text-base font-semibold text-ink">{legend}</legend>
      <div className="grid gap-x-4 sm:grid-cols-2">
        {options.map((o, i) => (
          <label key={o.value} className="flex min-h-11 items-center gap-3 font-body text-base text-ink">
            <input
              id={i === 0 ? name : undefined}
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className="size-5 shrink-0 accent-ink"
            />
            {o.label}
          </label>
        ))}
      </div>
      {error && (
        <p id={`${name}-error`} className="flex items-start gap-1.5 font-subhead text-sm text-[#9E2A2A]">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
    </fieldset>
  )
}

/** The checklist's "A Photo": a link the server will accept. */
export function hasPhoto(url: string): boolean {
  return url.trim().startsWith('https://')
}
