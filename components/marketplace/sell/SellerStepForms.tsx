'use client'

import { useActionState, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'

import {
  acceptSellerAgreementAction,
  saveInformDetailsAction,
  saveReturnPolicyAction,
  saveShippingProfileAction,
  seePayoutsAction,
  startPayoutsAction,
  type SellerStepState,
} from '@/lib/actions/marketplace/sellerOnboarding'
import { OptionalTag, RequiredNote, RequiredTag } from '@/components/forms/Field'
import { RETURN_POLICIES, RETURN_POLICY_LABELS, type ReturnPolicy } from '@/lib/marketplace/sellerSetup'

// Ticket 224: the forms inside the steps on /dashboard/sell. Each posts to its
// action in lib/actions/marketplace/sellerOnboarding.ts, which checks the page
// is the owner's own again.

type Action = (prev: unknown, fd: FormData) => Promise<SellerStepState>

const BUTTON =
  'inline-flex min-h-[44px] items-center gap-2 rounded-full bg-amber-gold px-5 font-subhead text-sm font-bold text-brand-black hover:bg-light-gold disabled:opacity-50'
const QUIET =
  'inline-flex min-h-[44px] items-center gap-2 rounded-full border border-charcoal/20 bg-white px-5 font-subhead text-sm font-semibold text-brand-black hover:border-amber-gold disabled:opacity-50'
const INPUT =
  'h-11 w-full rounded-lg border border-charcoal/20 bg-white px-3 font-body text-sm text-brand-black focus:border-amber-gold focus:outline-none'
const LABEL = 'block font-subhead text-xs font-semibold text-charcoal'

function StepForm({
  action,
  listingId,
  submit,
  quiet,
  children,
  testId,
}: {
  action: Action
  listingId: string
  submit: string
  quiet?: boolean
  children?: ReactNode
  testId: string
}) {
  const [state, dispatch, pending] = useActionState(action, null)
  return (
    <form action={dispatch} className="space-y-3" data-testid={testId}>
      <input type="hidden" name="listing_id" value={listingId} />
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={quiet ? QUIET : BUTTON}>
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {submit}
        </button>
        {state && 'error' in state && (
          <p role="alert" className="font-body text-sm text-red-700">
            {state.error}
          </p>
        )}
        {state && 'ok' in state && state.message && (
          <p role="status" className="font-body text-sm text-charcoal">
            {state.message}
          </p>
        )}
      </div>
    </form>
  )
}

export function AgreementForm({ listingId, version }: { listingId: string; version: string }) {
  return (
    <StepForm action={acceptSellerAgreementAction} listingId={listingId} submit="Accept and Continue" testId="sell-agreement-form">
      <input type="hidden" name="version" value={version} />
      <label className="flex items-start gap-2 font-body text-sm text-charcoal">
        <input type="checkbox" name="agree" required className="mt-0.5 size-4 accent-amber-gold" />
        <span>
          I agree to the Seller Agreement and the Shop policies.
          <RequiredTag />
        </span>
      </label>
    </StepForm>
  )
}

export function StartPayoutsForm({ listingId, again }: { listingId: string; again: boolean }) {
  return (
    <StepForm
      action={startPayoutsAction}
      listingId={listingId}
      submit={again ? 'Continue With Stripe' : 'Set Up Payouts With Stripe'}
      testId="sell-payouts-form"
    />
  )
}

export function SeePayoutsForm({ listingId }: { listingId: string }) {
  return <StepForm action={seePayoutsAction} listingId={listingId} submit="See Payouts" quiet testId="sell-see-payouts" />
}

export function ShippingProfileForm({ listingId }: { listingId: string }) {
  return (
    <StepForm action={saveShippingProfileAction} listingId={listingId} submit="Save Shipping" testId="sell-shipping-form">
      <RequiredNote />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="sm:col-span-2">
          <span className={LABEL}>Profile Name<RequiredTag /></span>
          <input name="name" required maxLength={80} defaultValue="Standard Shipping" className={INPUT} />
        </label>
        <label>
          <span className={LABEL}>First Item ($)<OptionalTag /></span>
          <input name="base" inputMode="decimal" placeholder="0 for free" className={INPUT} />
        </label>
        <label>
          <span className={LABEL}>Each Extra Item ($)<OptionalTag /></span>
          <input name="additional" inputMode="decimal" placeholder="0" className={INPUT} />
        </label>
        <label>
          <span className={LABEL}>Ships In, at Least (Days)<OptionalTag /></span>
          <input name="days_min" type="number" min={1} max={10} defaultValue={1} className={INPUT} />
        </label>
        <label>
          <span className={LABEL}>Ships In, at Most (Days)<OptionalTag /></span>
          <input name="days_max" type="number" min={1} max={10} defaultValue={3} className={INPUT} />
        </label>
      </div>
      <p className="font-body text-xs text-charcoal-soft">Leave a cost blank to ship it free. You ship your own orders, and you can add more profiles when you add a product.</p>
    </StepForm>
  )
}

export function ReturnPolicyForm({ listingId, current }: { listingId: string; current: ReturnPolicy | null }) {
  return (
    <StepForm action={saveReturnPolicyAction} listingId={listingId} submit="Save Return Policy" testId="sell-returns-form">
      <fieldset className="flex flex-wrap gap-3">
        <legend className="mb-1 w-full font-subhead text-xs font-semibold text-charcoal">
          Pick One<RequiredTag />
        </legend>
        {RETURN_POLICIES.map((p) => (
          <label
            key={p}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-charcoal/20 bg-white px-4 font-subhead text-sm text-brand-black has-[:checked]:border-amber-gold has-[:checked]:bg-amber-50"
          >
            <input type="radio" name="return_policy" value={p} defaultChecked={current === p} required className="accent-amber-gold" />
            {RETURN_POLICY_LABELS[p]}
          </label>
        ))}
      </fieldset>
      <p className="font-body text-xs text-charcoal-soft">
        Shoppers see this on each product. Damaged or wrong items are always yours to fix.
      </p>
    </StepForm>
  )
}

export interface InformInitial {
  legal_name: string
  line1: string
  line2: string
  city: string
  state: string
  postal_code: string
  contact_email: string
  contact_phone: string
  home_address_only: boolean
  personal_phone_only: boolean
}

export function InformDetailsForm({ listingId, initial }: { listingId: string; initial: InformInitial }) {
  const field = (name: keyof InformInitial, label: string, extra: Record<string, unknown> = {}) => (
    <label>
      <span className={LABEL}>
        {label}
        {extra.required ? <RequiredTag /> : <OptionalTag />}
      </span>
      <input name={name} defaultValue={initial[name] as string} className={INPUT} {...extra} />
    </label>
  )
  return (
    <StepForm action={saveInformDetailsAction} listingId={listingId} submit="Save Seller Details" testId="sell-inform-form">
      <RequiredNote />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">{field('legal_name', 'Legal Name or Business Name', { required: true, maxLength: 200 })}</div>
        <div className="sm:col-span-2">{field('line1', 'Street Address', { required: true, autoComplete: 'address-line1' })}</div>
        <div className="sm:col-span-2">{field('line2', 'Apartment or Suite', { autoComplete: 'address-line2' })}</div>
        {field('city', 'City', { required: true, autoComplete: 'address-level2' })}
        <div className="grid grid-cols-2 gap-3">
          {field('state', 'State', { required: true, maxLength: 2, autoComplete: 'address-level1' })}
          {field('postal_code', 'ZIP Code', { required: true, inputMode: 'numeric', autoComplete: 'postal-code' })}
        </div>
        {field('contact_email', 'Email for Shoppers', { required: true, type: 'email' })}
        {field('contact_phone', 'Phone', { required: true, type: 'tel', autoComplete: 'tel' })}
      </div>
      <label className="flex items-start gap-2 font-body text-sm text-charcoal">
        <input type="checkbox" name="home_address_only" defaultChecked={initial.home_address_only} className="mt-0.5 size-4 accent-amber-gold" />
        This is my home address and I have no business address. Shoppers would see only my state.
      </label>
      <label className="flex items-start gap-2 font-body text-sm text-charcoal">
        <input type="checkbox" name="personal_phone_only" defaultChecked={initial.personal_phone_only} className="mt-0.5 size-4 accent-amber-gold" />
        This is my personal phone and I have no business phone. Shoppers would see my email instead.
      </label>
    </StepForm>
  )
}
