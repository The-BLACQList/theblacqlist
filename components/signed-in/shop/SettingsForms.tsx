'use client'

import { useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

import { FOCUS_RING } from '@/components/account/refresh/look'
import type { SettingsProfile } from '@/components/marketplace/settings/ShopSettingsForms'
import { ReturnChoices, returnErrors } from '@/components/signed-in/shop/SellForms'
import { Field, ShopForm, fieldClass, type FieldErrors } from '@/components/signed-in/shop/ShopForm'
import { ShippingFields, shippingErrors } from '@/components/signed-in/shop/ShippingFields'
import {
  addShippingProfileAction,
  deleteShippingProfileAction,
  saveReturnsAction,
  saveShopAboutAction,
  saveVacationAction,
  setDefaultShippingProfileAction,
  updateShippingProfileAction,
} from '@/lib/actions/marketplace/shopSettings'
import type { ReturnPolicy } from '@/lib/marketplace/sellerSetup'
import { RETURN_NOTE_MAX, SHOP_ABOUT_MAX, VACATION_NOTE_MAX } from '@/lib/marketplace/shopSettings'

/**
 * Ticket 430: Shop Settings' forms in the new look. The same actions and field
 * names as ShopSettingsForms, which stays for today's look.
 */

/** A longer answer with a live count, tied to the field with its hint. */
function CountedField({
  id,
  name,
  label,
  hint,
  max,
  rows,
  start,
}: {
  id: string
  name: string
  label: string
  hint: string
  max: number
  rows: number
  start: string
}) {
  const [length, setLength] = useState(start.length)
  return (
    <div className="grid gap-1.5">
      <Field id={id} label={label} hint={hint} optional>
        {(p) => (
          <textarea
            {...p}
            aria-describedby={`${p['aria-describedby'] ?? ''} ${id}-count`.trim()}
            name={name}
            rows={rows}
            maxLength={max}
            defaultValue={start}
            onChange={(e) => setLength(e.target.value.length)}
            className={fieldClass(false, true)}
          />
        )}
      </Field>
      <p id={`${id}-count`} className="text-right font-subhead text-sm text-charcoal">
        {length} of {max}
      </p>
    </div>
  )
}

/** A native fold, so it opens before the script loads and keeps its test id. */
function Fold({
  label,
  item,
  open,
  testId,
  children,
}: {
  label: string
  item?: string
  open?: boolean
  testId: string
  children: ReactNode
}) {
  return (
    <details className="group" open={open} data-testid={testId}>
      <summary
        className={`inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg font-subhead text-base font-semibold text-ink underline-offset-4 hover:underline [&::-webkit-details-marker]:hidden ${FOCUS_RING}`}
      >
        {label}
        {item && <span className="sr-only">, {item}</span>}
        <ChevronDown
          className="size-4 shrink-0 text-charcoal transition-transform group-open:rotate-180 motion-reduce:transition-none"
          aria-hidden="true"
        />
      </summary>
      <div className="pb-2 pt-3">{children}</div>
    </details>
  )
}

const NOTE_HINT = 'Like “Back January 5. Orders placed before December 20 still ship.”'

export function VacationSettings({
  listingId,
  on,
  note,
}: {
  listingId: string
  on: boolean
  note: string | null
}) {
  const field = (id: string) => (
    <CountedField
      id={id}
      name="vacation_note"
      label="Note for Shoppers"
      hint={NOTE_HINT}
      max={VACATION_NOTE_MAX}
      rows={2}
      start={note ?? ''}
    />
  )
  if (!on)
    return (
      <ShopForm
        action={saveVacationAction}
        hidden={{ listing_id: listingId, vacation_mode: 'on' }}
        submit="Turn On Vacation Mode"
        pendingLabel="Saving"
        quiet
        again
        testId="settings-vacation-on"
      >
        {() => field('vacation_note_off')}
      </ShopForm>
    )
  return (
    <>
      <ShopForm
        action={saveVacationAction}
        hidden={{ listing_id: listingId, vacation_mode: 'on' }}
        submit="Save Note"
        pendingLabel="Saving"
        quiet
        again
        testId="settings-vacation-note"
      >
        {() => field('vacation_note_on')}
      </ShopForm>
      <ShopForm
        action={saveVacationAction}
        hidden={{ listing_id: listingId, vacation_mode: 'off', vacation_note: note ?? '' }}
        submit="Turn Off Vacation Mode"
        pendingLabel="Saving"
        again
        testId="settings-vacation-off"
      />
    </>
  )
}

export function AboutSettings({ listingId, about }: { listingId: string; about: string | null }) {
  return (
    <ShopForm
      action={saveShopAboutAction}
      hidden={{ listing_id: listingId }}
      submit="Save About"
      pendingLabel="Saving"
      again
      testId="settings-about"
    >
      {() => (
        <CountedField
          id="shop_about"
          name="shop_about"
          label="About This Shop"
          hint="Who makes your products, where, and what makes them yours."
          max={SHOP_ABOUT_MAX}
          rows={5}
          start={about ?? ''}
        />
      )}
    </ShopForm>
  )
}

export function ReturnsSettings({
  listingId,
  policy,
  note,
}: {
  listingId: string
  policy: ReturnPolicy | null
  note: string | null
}) {
  const id = 'settings-return-policy'
  return (
    <ShopForm
      action={saveReturnsAction}
      hidden={{ listing_id: listingId }}
      submit="Save Returns"
      pendingLabel="Saving"
      again
      testId="settings-returns"
      check={returnErrors(id)}
      note="A note on one product shows in place of this one."
    >
      {(errors) => (
        <>
          <ReturnChoices id={id} legend="Return Policy" current={policy} error={errors[id]} />
          <CountedField
            id="return_note"
            name="return_note"
            label="Return Note"
            hint="Like “Unused items in their original packaging. Shoppers pay return shipping.”"
            max={RETURN_NOTE_MAX}
            rows={3}
            start={note ?? ''}
          />
        </>
      )}
    </ShopForm>
  )
}

const dollars = (cents: number | null) => (cents === null ? '' : (cents / 100).toFixed(2))

export function AddProfile({ listingId, first }: { listingId: string; first: boolean }) {
  return (
    <Fold label="Add a Shipping Profile" open={first} testId="settings-add-profile">
      <ShopForm
        action={addShippingProfileAction}
        hidden={{ listing_id: listingId }}
        submit="Add Profile"
        pendingLabel="Saving"
        quiet={!first}
        again
        testId="settings-add-profile-form"
        check={shippingErrors('new-profile')}
      >
        {(errors: FieldErrors) => (
          <ShippingFields
            prefix="new-profile"
            start={{ name: '', base: '', additional: '', daysMin: 1, daysMax: 3, freeOver: '' }}
            errors={errors}
          />
        )}
      </ShopForm>
    </Fold>
  )
}

export function ProfileSettings({
  listingId,
  profile,
  others,
  productsUsing,
}: {
  listingId: string
  profile: SettingsProfile
  others: { id: string; name: string }[]
  productsUsing: number
}) {
  const prefix = `profile-${profile.id}`
  const hidden = { listing_id: listingId, profile_id: profile.id }
  const moveId = `move-${profile.id}`
  return (
    <div className="grid gap-1">
      <Fold label="Edit Profile" item={profile.name} testId="settings-profile-edit">
        <ShopForm
          action={updateShippingProfileAction}
          hidden={hidden}
          submit="Save Profile"
          item={profile.name}
          pendingLabel="Saving"
          quiet
          again
          testId="settings-profile-form"
          check={shippingErrors(prefix)}
          note="New costs apply to new orders. Orders already placed keep what the shopper paid."
        >
          {(errors) => (
            <ShippingFields
              prefix={prefix}
              start={{
                name: profile.name,
                base: dollars(profile.base_cents),
                additional: dollars(profile.additional_item_cents),
                daysMin: profile.processing_days_min,
                daysMax: profile.processing_days_max,
                freeOver: dollars(profile.free_over_cents),
              }}
              errors={errors}
            />
          )}
        </ShopForm>
      </Fold>
      <Fold label="Delete Profile" item={profile.name} testId="settings-profile-delete">
        {productsUsing > 0 && others.length === 0 ? (
          <p className="font-body text-base text-charcoal">
            {productsUsing === 1 ? '1 product uses' : `${productsUsing} products use`} this profile.
            Add another shipping profile first, then delete this one.
          </p>
        ) : (
          <ShopForm
            action={deleteShippingProfileAction}
            hidden={hidden}
            submit="Delete This Profile"
            item={profile.name}
            pendingLabel="Deleting"
            danger
            again
            testId="settings-profile-delete-form"
          >
            {() =>
              productsUsing > 0 ? (
                <Field
                  id={moveId}
                  label={`Move Its ${productsUsing === 1 ? '1 Product' : `${productsUsing} Products`} To`}
                >
                  {(p) => (
                    <select
                      {...p}
                      name="move_to"
                      defaultValue={others[0]?.id}
                      className={fieldClass(false)}
                    >
                      {others.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
              ) : (
                <p className="font-body text-base text-charcoal">No products use this profile.</p>
              )
            }
          </ShopForm>
        )}
      </Fold>
      {!profile.is_default && (
        <div className="mt-2">
          <ShopForm
            action={setDefaultShippingProfileAction}
            hidden={hidden}
            submit="Make Default"
            item={profile.name}
            pendingLabel="Saving"
            quiet
            again
            testId="settings-profile-default"
          />
        </div>
      )}
    </div>
  )
}
