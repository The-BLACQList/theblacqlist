'use client'

// Ticket 212: the brand claim form. Role, a contact email at the brand, the
// attest box, the captcha. Nothing on the brand changes until the founder
// approves.

import { useActionState } from 'react'
import Link from 'next/link'
import { AlertCircle, CheckCircle, Loader2 } from 'lucide-react'

import { TurnstileWidget } from '@/components/security/TurnstileWidget'
import { submitBrandClaimAction } from '@/lib/actions/marketplace/brandClaims'
import { BRAND_CLAIM_ROLES, brandClaimAttestText } from '@/lib/marketplace/brandClaims'

const inputCls =
  'w-full h-11 px-3 rounded-lg border border-charcoal/20 bg-white font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/60 aria-[invalid=true]:border-red-400'

export function ClaimBrandForm({ brandId, brandName }: { brandId: string; brandName: string }) {
  const [state, formAction, isPending] = useActionState(submitBrandClaimAction, null)

  if (state?.ok) {
    return (
      <div className="rounded-xl bg-white border border-charcoal/10 p-6 md:p-8">
        <div className="flex items-start gap-3 mb-4">
          <CheckCircle className="size-6 text-amber flex-shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h2 className="font-headline text-xl text-brand-black mb-1">Claim Sent</h2>
            <p className="font-body text-sm text-charcoal leading-relaxed">
              We&apos;ll check your claim for <span className="font-semibold">{brandName}</span> and show our
              answer on your dashboard.
            </p>
          </div>
        </div>
        <Link
          href="/dashboard"
          className="inline-flex items-center font-subhead text-sm font-semibold text-amber hover:text-light-gold underline underline-offset-2"
        >
          Go to Your Dashboard
        </Link>
      </div>
    )
  }

  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined
  const error = state && !state.ok ? state.error : undefined

  return (
    <form action={formAction} className="space-y-6" noValidate>
      <input type="hidden" name="brand_id" value={brandId} />

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 px-4 py-3">
          <AlertCircle className="size-4 text-red-500 flex-shrink-0 mt-0.5" aria-hidden="true" />
          <p className="font-body text-sm text-red-700">{error}</p>
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="role_at_brand" className="block font-subhead text-sm font-semibold text-brand-black">
          Your Role at {brandName}
        </label>
        <select
          id="role_at_brand"
          name="role_at_brand"
          defaultValue=""
          aria-invalid={fieldErrors?.role_at_brand ? true : undefined}
          className={inputCls}
        >
          <option value="" disabled>
            Pick One
          </option>
          {BRAND_CLAIM_ROLES.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
        {fieldErrors?.role_at_brand && <p className="font-body text-xs text-red-600">{fieldErrors.role_at_brand}</p>}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="contact_email" className="block font-subhead text-sm font-semibold text-brand-black">
          Work Email
        </label>
        <p className="font-body text-xs text-charcoal-soft">
          An email at the brand, or the contact email on its website. We use it to check the claim.
        </p>
        <input
          id="contact_email"
          name="contact_email"
          type="email"
          autoComplete="email"
          aria-invalid={fieldErrors?.contact_email ? true : undefined}
          className={inputCls}
        />
        {fieldErrors?.contact_email && <p className="font-body text-xs text-red-600">{fieldErrors.contact_email}</p>}
      </div>

      <div className="space-y-1.5">
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            name="attest"
            aria-invalid={fieldErrors?.attest ? true : undefined}
            className="mt-0.5 size-4 rounded border-charcoal/30 accent-amber-gold"
          />
          <span className="font-body text-sm text-charcoal leading-relaxed">
            {brandClaimAttestText(brandName)} See our{' '}
            <Link
              href="/terms#business-listings"
              target="_blank"
              className="text-amber hover:text-light-gold underline underline-offset-2"
            >
              Terms
            </Link>
            .
          </span>
        </label>
        {fieldErrors?.attest && <p className="font-body text-xs text-red-600">{fieldErrors.attest}</p>}
      </div>

      <TurnstileWidget resetKey={state} />

      <button
        type="submit"
        disabled={isPending}
        className="w-full inline-flex items-center justify-center gap-2 h-12 px-6 rounded-full bg-amber-gold hover:bg-light-gold disabled:opacity-60 disabled:cursor-not-allowed text-brand-black font-subhead font-bold text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-gold"
      >
        {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
        {isPending ? 'Sending…' : 'Claim This Brand'}
      </button>
    </form>
  )
}
