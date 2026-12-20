'use client'

// Ticket 216: Suggest a Brand, from an empty department page. Brand name, a
// link and an optional note. From Shop My List (218) the department isn't
// known, so the form asks for it. The row lands in problem_reports, the inbox
// /admin/feedback reads (lib/actions/marketplace/suggestBrand.ts).

import { useActionState, useState } from 'react'
import { AlertCircle, CheckCircle, Loader2 } from 'lucide-react'

import { HoneypotField } from '@/components/security/HoneypotField'
import { TurnstileWidget } from '@/components/security/TurnstileWidget'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { suggestBrandAction } from '@/lib/actions/marketplace/suggestBrand'
import { BRAND_LINK_MAX, BRAND_NAME_MAX, BRAND_NOTE_MAX } from '@/lib/marketplace/brandSuggestion'
import { DEPARTMENT_LABELS, PRODUCT_DEPARTMENTS, type ProductDepartment } from '@/lib/marketplace/departments'

import { SUGGEST_COPY } from './copy'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'
const inputCls =
  'w-full rounded-lg border border-charcoal/20 bg-white px-3 font-body text-base text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/60 aria-[invalid=true]:border-red-400'

function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string
  label: string
  hint?: string
  error?: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block font-subhead text-sm font-semibold text-brand-black">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="font-body text-xs text-charcoal-soft">
          {hint}
        </p>
      )}
      {children}
      {error && (
        <p id={`${id}-error`} className="font-body text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}

function describedBy(id: string, hint: boolean, error: boolean): string | undefined {
  const ids = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean)
  return ids.length ? ids.join(' ') : undefined
}

function SuggestForm({
  department,
  departmentLabel,
}: {
  department: ProductDepartment | null
  departmentLabel: string | null
}) {
  const [state, formAction, isPending] = useActionState(suggestBrandAction, null)

  if (state?.ok) {
    return (
      <div className="px-5 py-8 text-center" role="status" aria-live="polite" data-testid="suggest-brand-thanks">
        <CheckCircle className="mx-auto mb-3 size-10 text-amber" aria-hidden="true" />
        <p className="mb-1 font-subhead text-base font-semibold text-brand-black">{SUGGEST_COPY.thanksTitle}</p>
        <p className="mb-4 font-body text-sm text-charcoal-soft">{SUGGEST_COPY.thanksBody}</p>
        <DialogClose
          className={`inline-flex h-11 items-center rounded-lg bg-charcoal/8 px-5 font-subhead text-sm font-semibold text-brand-black hover:bg-charcoal/15 ${focusRing}`}
        >
          {SUGGEST_COPY.close}
        </DialogClose>
      </div>
    )
  }

  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined
  const error = state && !state.ok ? state.error : undefined

  return (
    <form action={formAction} className="relative space-y-4 px-5 py-4" noValidate data-testid="suggest-brand-form">
      {department && <input type="hidden" name="department" value={department} />}
      <HoneypotField />
      <p className="font-body text-sm text-charcoal-soft">
        {departmentLabel ? SUGGEST_COPY.intro(departmentLabel) : SUGGEST_COPY.introShop}
      </p>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <AlertCircle className="mt-0.5 size-4 flex-shrink-0 text-red-500" aria-hidden="true" />
          <p className="font-body text-sm text-red-700">{error}</p>
        </div>
      )}

      {!department && (
        <Field id="suggest-brand-department" label={SUGGEST_COPY.department} error={fieldErrors?.department}>
          <select
            id="suggest-brand-department"
            name="department"
            required
            defaultValue=""
            aria-invalid={fieldErrors?.department ? true : undefined}
            aria-describedby={describedBy('suggest-brand-department', false, !!fieldErrors?.department)}
            className={`${inputCls} h-11`}
          >
            <option value="" disabled>
              {SUGGEST_COPY.pickDepartment}
            </option>
            {PRODUCT_DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {DEPARTMENT_LABELS[d]}
              </option>
            ))}
          </select>
        </Field>
      )}

      <Field id="suggest-brand-name" label={SUGGEST_COPY.name} error={fieldErrors?.brand_name}>
        <input
          id="suggest-brand-name"
          name="brand_name"
          type="text"
          required
          maxLength={BRAND_NAME_MAX}
          autoComplete="off"
          aria-invalid={fieldErrors?.brand_name ? true : undefined}
          aria-describedby={describedBy('suggest-brand-name', false, !!fieldErrors?.brand_name)}
          className={`${inputCls} h-11`}
        />
      </Field>

      <Field id="suggest-brand-link" label={SUGGEST_COPY.link} hint={SUGGEST_COPY.linkHint} error={fieldErrors?.link}>
        <input
          id="suggest-brand-link"
          name="link"
          type="text"
          inputMode="url"
          required
          maxLength={BRAND_LINK_MAX}
          autoComplete="off"
          placeholder="https://"
          aria-invalid={fieldErrors?.link ? true : undefined}
          aria-describedby={describedBy('suggest-brand-link', true, !!fieldErrors?.link)}
          className={`${inputCls} h-11`}
        />
      </Field>

      <Field id="suggest-brand-note" label={SUGGEST_COPY.note} hint={SUGGEST_COPY.noteHint} error={fieldErrors?.note}>
        <textarea
          id="suggest-brand-note"
          name="note"
          rows={3}
          maxLength={BRAND_NOTE_MAX}
          aria-invalid={fieldErrors?.note ? true : undefined}
          aria-describedby={describedBy('suggest-brand-note', true, !!fieldErrors?.note)}
          className={`${inputCls} resize-y py-2`}
        />
      </Field>

      <TurnstileWidget resetKey={state} />

      <button
        type="submit"
        disabled={isPending}
        className={`inline-flex min-h-[44px] items-center gap-2 rounded-full bg-brand-black px-6 font-subhead text-sm font-bold text-white hover:bg-charcoal disabled:opacity-60 ${focusRing}`}
      >
        {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
        {isPending ? SUGGEST_COPY.sending : SUGGEST_COPY.submit}
      </button>
    </form>
  )
}

export function SuggestBrandButton({
  department,
  departmentLabel,
  tone = 'dark',
}: {
  department: ProductDepartment | null
  departmentLabel: string | null
  /** 'amber': an outlined amber button, for Shop My List's rows (407). */
  tone?: 'dark' | 'amber'
}) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        data-testid="suggest-brand-button"
        className={
          tone === 'amber'
            ? `inline-flex min-h-[44px] items-center justify-center rounded-full border border-amber bg-white px-4 font-body text-sm font-semibold text-amber hover:bg-amber hover:text-white ${focusRing}`
            : `inline-flex min-h-[44px] items-center justify-center rounded-full bg-brand-black px-6 font-subhead text-sm font-bold text-white hover:bg-charcoal ${focusRing}`
        }
      >
        {SUGGEST_COPY.title}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader className="border-b border-charcoal/10 px-5 py-4 pr-12">
          <DialogTitle>{SUGGEST_COPY.title}</DialogTitle>
          <DialogDescription className="sr-only">
            {departmentLabel ? SUGGEST_COPY.intro(departmentLabel) : SUGGEST_COPY.introShop}
          </DialogDescription>
        </DialogHeader>
        {/* Remounts on each open, so a sent form starts fresh next time. */}
        {open && <SuggestForm department={department} departmentLabel={departmentLabel} />}
      </DialogContent>
    </Dialog>
  )
}
