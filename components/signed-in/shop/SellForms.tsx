'use client'

import { CircleAlert } from 'lucide-react'

import { FOCUS_RING } from '@/components/account/refresh/look'
import type { InformInitial } from '@/components/marketplace/sell/SellerStepForms'
import { Field, ShopForm, fieldClass, type FieldErrors } from '@/components/signed-in/shop/ShopForm'
import { ShippingFields, shippingErrors } from '@/components/signed-in/shop/ShippingFields'
import {
  acceptSellerAgreementAction,
  saveInformDetailsAction,
  saveReturnPolicyAction,
  saveShippingProfileAction,
  seePayoutsAction,
  startPayoutsAction,
} from '@/lib/actions/marketplace/sellerOnboarding'
import { parseInformForm } from '@/lib/marketplace/inform'
import {
  RETURN_POLICIES,
  RETURN_POLICY_LABELS,
  type ReturnPolicy,
} from '@/lib/marketplace/sellerSetup'

/**
 * Ticket 430: the forms inside Shop Setup's steps, in the new look. The same
 * actions and field names as SellerStepForms, which stays for today's look.
 */

function InlineError({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} className="flex items-start gap-1.5 font-subhead text-sm text-[#9E2A2A]">
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      {children}
    </p>
  )
}

/** One checkbox whose whole row is the target. */
function CheckRow({
  id,
  name,
  label,
  defaultChecked,
  error,
}: {
  id: string
  name: string
  label: string
  defaultChecked?: boolean
  error?: string
}) {
  return (
    <div className="grid gap-1.5">
      <label
        htmlFor={id}
        className="flex min-h-11 cursor-pointer items-start gap-3 py-2 font-body text-base text-ink"
      >
        <input
          id={id}
          type="checkbox"
          name={name}
          defaultChecked={defaultChecked}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`mt-0.5 size-5 shrink-0 accent-ink ${FOCUS_RING}`}
        />
        <span>{label}</span>
      </label>
      {error && <InlineError id={`${id}-error`}>{error}</InlineError>}
    </div>
  )
}

/** The three return policies as radio rows. `current` null means none picked yet. */
export function ReturnChoices({
  id,
  legend,
  current,
  error,
}: {
  id: string
  legend: string
  current: ReturnPolicy | null
  error?: string
}) {
  return (
    <fieldset
      className="m-0 grid min-w-0 gap-2 border-0 p-0"
      aria-describedby={error ? `${id}-error` : undefined}
    >
      <legend className="mb-1.5 p-0 font-subhead text-base font-semibold text-ink">{legend}</legend>
      {RETURN_POLICIES.map((p, i) => (
        <label
          key={p}
          className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl bg-white px-4 py-2 font-subhead text-base text-ink has-[:checked]:border-ink has-[:checked]:bg-[#ECEBEF] has-[:checked]:font-semibold ${
            error ? 'border-2 border-[#9E2A2A]' : 'border border-[#85838A]'
          }`}
        >
          <input
            id={i === 0 ? id : undefined}
            type="radio"
            name="return_policy"
            value={p}
            defaultChecked={current === p}
            aria-invalid={error ? true : undefined}
            className={`size-5 shrink-0 accent-ink ${FOCUS_RING}`}
          />
          {RETURN_POLICY_LABELS[p]}
        </label>
      ))}
      {error && <InlineError id={`${id}-error`}>{error}</InlineError>}
    </fieldset>
  )
}

export const returnErrors =
  (id: string) =>
  (fd: FormData): FieldErrors =>
    fd.get('return_policy') ? {} : { [id]: 'Pick a return policy.' }

export function AgreementForm({ listingId, version }: { listingId: string; version: string }) {
  const id = 'sell-agree'
  return (
    <ShopForm
      action={acceptSellerAgreementAction}
      hidden={{ listing_id: listingId, version }}
      submit="Accept and Continue"
      pendingLabel="Saving"
      again
      testId="sell-agreement-form"
      check={(fd): FieldErrors =>
        fd.get('agree') ? {} : { [id]: 'Tick the box to accept the Seller Agreement.' }
      }
    >
      {(errors) => (
        <CheckRow
          id={id}
          name="agree"
          label="I agree to the Seller Agreement and the Shop policies."
          error={errors[id]}
        />
      )}
    </ShopForm>
  )
}

export function StartPayoutsForm({ listingId, again }: { listingId: string; again: boolean }) {
  return (
    <ShopForm
      action={startPayoutsAction}
      hidden={{ listing_id: listingId }}
      submit={again ? 'Continue With Stripe' : 'Set Up Payouts With Stripe'}
      pendingLabel="Opening Stripe"
      again
      testId="sell-payouts-form"
    />
  )
}

export function SeePayoutsForm({ listingId }: { listingId: string }) {
  return (
    <ShopForm
      action={seePayoutsAction}
      hidden={{ listing_id: listingId }}
      submit="See Payouts"
      pendingLabel="Opening Stripe"
      quiet
      again
      testId="sell-see-payouts"
    />
  )
}

export function ShippingStepForm({ listingId }: { listingId: string }) {
  return (
    <ShopForm
      action={saveShippingProfileAction}
      hidden={{ listing_id: listingId }}
      submit="Save Shipping"
      pendingLabel="Saving"
      again
      testId="sell-shipping-form"
      check={shippingErrors('sell-shipping')}
    >
      {(errors) => (
        <ShippingFields
          prefix="sell-shipping"
          start={{ name: 'Standard Shipping', base: '', additional: '', daysMin: 1, daysMax: 3 }}
          errors={errors}
        />
      )}
    </ShopForm>
  )
}

export function ReturnStepForm({
  listingId,
  current,
}: {
  listingId: string
  current: ReturnPolicy | null
}) {
  const id = 'sell-return-policy'
  return (
    <ShopForm
      action={saveReturnPolicyAction}
      hidden={{ listing_id: listingId }}
      submit="Save Return Policy"
      pendingLabel="Saving"
      quiet={current !== null}
      again
      testId="sell-returns-form"
      check={returnErrors(id)}
    >
      {(errors) => <ReturnChoices id={id} legend="Pick One" current={current} error={errors[id]} />}
    </ShopForm>
  )
}

/** parseInformForm's own message, put under the field it is about. */
function informErrors(fd: FormData): FieldErrors {
  const t = (k: string) => fd.get(k)?.toString().trim() ?? ''
  const base = {
    legal_name: 'Shop Name',
    line1: '1 Main St',
    line2: '',
    city: 'City',
    state: 'GA',
    postal_code: '30301',
    contact_email: 'a@b.co',
    contact_phone: '4045550100',
    home_address_only: false,
    personal_phone_only: false,
  }
  const out: FieldErrors = {}
  // One field at a time against the real rules, so the two can't drift apart.
  for (const k of [
    'legal_name',
    'line1',
    'city',
    'state',
    'postal_code',
    'contact_email',
    'contact_phone',
  ] as const) {
    const res = parseInformForm({ ...base, [k]: t(k) })
    if (!res.ok)
      out[`inform-${k}`] =
        k === 'line1' ? 'Add your street address.' : k === 'city' ? 'Add your city.' : res.error
  }
  return out
}

export function InformForm({ listingId, initial }: { listingId: string; initial: InformInitial }) {
  return (
    <ShopForm
      action={saveInformDetailsAction}
      hidden={{ listing_id: listingId }}
      submit="Save Seller Details"
      pendingLabel="Saving"
      again
      testId="sell-inform-form"
      check={informErrors}
    >
      {(errors) => {
        const field = (
          name: Exclude<keyof InformInitial, 'home_address_only' | 'personal_phone_only'>,
          label: string,
          extra: React.InputHTMLAttributes<HTMLInputElement> = {},
          more: { optional?: boolean; hint?: string } = {}
        ) => (
          <Field id={`inform-${name}`} label={label} {...more} error={errors[`inform-${name}`]}>
            {(p) => (
              <input
                {...p}
                name={name}
                defaultValue={initial[name]}
                className={fieldClass(!!errors[`inform-${name}`])}
                {...extra}
              />
            )}
          </Field>
        )
        return (
          <>
            <div className="grid items-start gap-4 md:grid-cols-2 md:[&>*:nth-child(-n+3)]:col-span-2">
              {field('legal_name', 'Legal Name or Business Name', { maxLength: 200 })}
              {field('line1', 'Street Address', { autoComplete: 'address-line1' })}
              {field(
                'line2',
                'Apartment or Suite',
                { autoComplete: 'address-line2' },
                { optional: true }
              )}
              {field('city', 'City', { autoComplete: 'address-level2' })}
              {field(
                'state',
                'State',
                { maxLength: 2, autoComplete: 'address-level1' },
                { hint: 'Two letters, like GA.' }
              )}
              {field('postal_code', 'ZIP Code', {
                inputMode: 'numeric',
                autoComplete: 'postal-code',
              })}
              {field('contact_phone', 'Phone', { type: 'tel', autoComplete: 'tel' })}
              {field('contact_email', 'Email for Shoppers', { type: 'email' })}
            </div>
            <div className="grid gap-1">
              <CheckRow
                id="inform-home"
                name="home_address_only"
                defaultChecked={initial.home_address_only}
                label="This is my home address and I have no business address. Shoppers would see only my state."
              />
              <CheckRow
                id="inform-personal"
                name="personal_phone_only"
                defaultChecked={initial.personal_phone_only}
                label="This is my personal phone and I have no business phone. Shoppers would see my email instead."
              />
            </div>
          </>
        )
      }}
    </ShopForm>
  )
}
