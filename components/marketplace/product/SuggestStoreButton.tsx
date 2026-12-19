'use client'

// Ticket 217: Suggest a Store, on a product page with no stores reported. The
// row lands in problem_reports, the inbox /admin/feedback reads
// (lib/actions/marketplace/suggestStore.ts). Same form shape as 216's Suggest
// a Brand.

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
import { suggestStoreAction } from '@/lib/actions/marketplace/suggestStore'
import { BRAND_NOTE_MAX, STORE_NAME_MAX, STORE_WHERE_MAX } from '@/lib/marketplace/brandSuggestion'

import { SUGGEST_STORE_COPY as COPY } from './copy'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'
const inputCls =
  'w-full rounded-lg border border-charcoal/20 bg-white px-3 font-body text-base text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/60 aria-[invalid=true]:border-red-400'

function described(id: string, hint: boolean, error: boolean): string | undefined {
  const ids = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean)
  return ids.length ? ids.join(' ') : undefined
}

function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: React.ReactNode }) {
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

function SuggestForm({ productSlug, productName }: { productSlug: string; productName: string | null }) {
  const [state, formAction, isPending] = useActionState(suggestStoreAction, null)

  if (state?.ok) {
    return (
      <div className="px-5 py-8 text-center" role="status" aria-live="polite" data-testid="suggest-store-thanks">
        <CheckCircle className="mx-auto mb-3 size-10 text-amber" aria-hidden="true" />
        <p className="mb-1 font-subhead text-base font-semibold text-brand-black">{COPY.thanksTitle}</p>
        <p className="mb-4 font-body text-sm text-charcoal-soft">{COPY.thanksBody}</p>
        <DialogClose
          className={`inline-flex h-11 items-center rounded-lg bg-charcoal/8 px-5 font-subhead text-sm font-semibold text-brand-black hover:bg-charcoal/15 ${focusRing}`}
        >
          {COPY.close}
        </DialogClose>
      </div>
    )
  }

  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined
  const error = state && !state.ok ? state.error : undefined

  return (
    <form action={formAction} className="relative space-y-4 px-5 py-4" noValidate data-testid="suggest-store-form">
      <input type="hidden" name="product_slug" value={productSlug} />
      <HoneypotField />
      <p className="font-body text-sm text-charcoal-soft">{productName ? COPY.intro(productName) : COPY.introAny}</p>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <AlertCircle className="mt-0.5 size-4 flex-shrink-0 text-red-500" aria-hidden="true" />
          <p className="font-body text-sm text-red-700">{error}</p>
        </div>
      )}

      <Field id="suggest-store-name" label={COPY.name} error={fieldErrors?.store_name}>
        <input
          id="suggest-store-name"
          name="store_name"
          type="text"
          required
          maxLength={STORE_NAME_MAX}
          autoComplete="off"
          aria-invalid={fieldErrors?.store_name ? true : undefined}
          aria-describedby={described('suggest-store-name', false, !!fieldErrors?.store_name)}
          className={`${inputCls} h-11`}
        />
      </Field>

      <Field id="suggest-store-where" label={COPY.where} hint={COPY.whereHint} error={fieldErrors?.where}>
        <input
          id="suggest-store-where"
          name="where"
          type="text"
          required
          maxLength={STORE_WHERE_MAX}
          autoComplete="off"
          aria-invalid={fieldErrors?.where ? true : undefined}
          aria-describedby={described('suggest-store-where', true, !!fieldErrors?.where)}
          className={`${inputCls} h-11`}
        />
      </Field>

      <Field id="suggest-store-note" label={COPY.note} hint={COPY.noteHint} error={fieldErrors?.note}>
        <textarea
          id="suggest-store-note"
          name="note"
          rows={3}
          maxLength={BRAND_NOTE_MAX}
          aria-invalid={fieldErrors?.note ? true : undefined}
          aria-describedby={described('suggest-store-note', true, !!fieldErrors?.note)}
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
        {isPending ? COPY.sending : COPY.submit}
      </button>
    </form>
  )
}

/** With no product (the Shop home, 405) it asks for any store that carries Black-owned brands. */
export function SuggestStoreButton({
  productSlug = '',
  productName = null,
  className,
}: {
  productSlug?: string
  productName?: string | null
  className?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        data-testid="suggest-store-button"
        className={
          className ??
          `inline-flex min-h-[44px] items-center justify-center rounded-full bg-brand-black px-6 font-subhead text-sm font-bold text-white hover:bg-charcoal ${focusRing}`
        }
      >
        {COPY.title}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader className="border-b border-charcoal/10 px-5 py-4 pr-12">
          <DialogTitle>{COPY.title}</DialogTitle>
          <DialogDescription className="sr-only">{productName ? COPY.intro(productName) : COPY.introAny}</DialogDescription>
        </DialogHeader>
        {open && <SuggestForm productSlug={productSlug} productName={productName} />}
      </DialogContent>
    </Dialog>
  )
}
