'use client'

import { useActionState, useState, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'

import {
  addShippingProfileAction,
  deleteShippingProfileAction,
  saveReturnsAction,
  saveShopAboutAction,
  saveVacationAction,
  setDefaultShippingProfileAction,
  updateShippingProfileAction,
  type SettingsState,
} from '@/lib/actions/marketplace/shopSettings'
import { OptionalTag } from '@/components/forms/Field'
import { RETURN_POLICIES, RETURN_POLICY_LABELS, type ReturnPolicy } from '@/lib/marketplace/sellerSetup'
import { RETURN_NOTE_MAX, SHOP_ABOUT_MAX, VACATION_NOTE_MAX } from '@/lib/marketplace/shopSettings'

// Shop round 2, 2e: the forms on /dashboard/shop/settings. Each posts to its
// action in lib/actions/marketplace/shopSettings.ts, which checks the page is
// the owner's own again.

type Action = (prev: unknown, fd: FormData) => Promise<SettingsState>

const BUTTON =
  'inline-flex min-h-[44px] items-center gap-2 rounded-full bg-amber-gold px-5 font-subhead text-sm font-bold text-brand-black hover:bg-light-gold disabled:opacity-50'
const QUIET =
  'inline-flex min-h-[44px] items-center gap-2 rounded-full border border-charcoal/20 bg-white px-5 font-subhead text-sm font-semibold text-brand-black hover:border-amber-gold disabled:opacity-50'
const DANGER =
  'inline-flex min-h-[44px] items-center gap-2 rounded-full border border-red-200 bg-white px-5 font-subhead text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50'
const INPUT =
  'h-11 w-full rounded-lg border border-charcoal/20 bg-white px-3 font-body text-sm text-brand-black focus:border-amber-gold focus:outline-none'
const AREA =
  'w-full rounded-lg border border-charcoal/20 bg-white px-3 py-2 font-body text-sm text-brand-black focus:border-amber-gold focus:outline-none'
const LABEL = 'block font-subhead text-xs font-semibold text-charcoal'

function SettingsForm({
  action,
  listingId,
  submit,
  style = BUTTON,
  children,
  testId,
  className = 'space-y-3',
}: {
  action: Action
  listingId: string
  submit: string
  style?: string
  children?: ReactNode
  testId: string
  className?: string
}) {
  const [state, dispatch, pending] = useActionState(action, null)
  return (
    <form action={dispatch} className={className} data-testid={testId}>
      <input type="hidden" name="listing_id" value={listingId} />
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={style}>
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {submit}
        </button>
        {state && 'error' in state && (
          <p role="alert" className="font-body text-sm text-red-700">
            {state.error}
          </p>
        )}
        {state && 'ok' in state && (
          <p role="status" className="font-body text-sm text-charcoal" data-testid={`${testId}-saved`}>
            {state.message}
          </p>
        )}
      </div>
    </form>
  )
}

/** A textarea with a live count against its limit. */
function CountedArea({
  name,
  id,
  max,
  rows,
  defaultValue,
  placeholder,
}: {
  name: string
  id: string
  max: number
  rows: number
  defaultValue: string
  placeholder?: string
}) {
  const [length, setLength] = useState(defaultValue.length)
  return (
    <>
      <textarea
        id={id}
        name={name}
        rows={rows}
        maxLength={max}
        defaultValue={defaultValue}
        placeholder={placeholder}
        onChange={(e) => setLength(e.target.value.length)}
        className={AREA}
      />
      <p className="text-right font-body text-xs text-charcoal-soft" aria-live="polite">
        {length} of {max}
      </p>
    </>
  )
}

// ─── Vacation Mode ──────────────────────────────────────────────────────────

export function VacationForm({ listingId, on, note }: { listingId: string; on: boolean; note: string | null }) {
  if (!on) {
    return (
      <SettingsForm action={saveVacationAction} listingId={listingId} submit="Turn On Vacation Mode" style={QUIET} testId="settings-vacation-on">
        <input type="hidden" name="vacation_mode" value="on" />
        <label htmlFor="vacation_note_off" className={LABEL}>
          Note for Shoppers
          <OptionalTag surface="kit" />
        </label>
        <CountedArea
          id="vacation_note_off"
          name="vacation_note"
          max={VACATION_NOTE_MAX}
          rows={2}
          defaultValue={note ?? ''}
          placeholder="Back January 5. Orders placed before December 20 still ship."
        />
      </SettingsForm>
    )
  }
  return (
    <div className="space-y-4">
      <SettingsForm action={saveVacationAction} listingId={listingId} submit="Save Note" style={QUIET} testId="settings-vacation-note">
        <input type="hidden" name="vacation_mode" value="on" />
        <label htmlFor="vacation_note_on" className={LABEL}>
          Note for Shoppers
          <OptionalTag surface="kit" />
        </label>
        <CountedArea id="vacation_note_on" name="vacation_note" max={VACATION_NOTE_MAX} rows={2} defaultValue={note ?? ''} />
      </SettingsForm>
      <SettingsForm action={saveVacationAction} listingId={listingId} submit="Turn Off Vacation Mode" testId="settings-vacation-off">
        <input type="hidden" name="vacation_mode" value="off" />
        <input type="hidden" name="vacation_note" value={note ?? ''} />
      </SettingsForm>
    </div>
  )
}

// ─── About This Shop ────────────────────────────────────────────────────────

export function ShopAboutForm({ listingId, about }: { listingId: string; about: string | null }) {
  return (
    <SettingsForm action={saveShopAboutAction} listingId={listingId} submit="Save About" testId="settings-about">
      <label htmlFor="shop_about" className={LABEL}>
        About This Shop
        <OptionalTag surface="kit" />
      </label>
      <CountedArea
        id="shop_about"
        name="shop_about"
        max={SHOP_ABOUT_MAX}
        rows={5}
        defaultValue={about ?? ''}
        placeholder="Who makes your products, where, and what makes them yours."
      />
    </SettingsForm>
  )
}

// ─── Returns ────────────────────────────────────────────────────────────────

export function ReturnsForm({ listingId, policy, note }: { listingId: string; policy: ReturnPolicy | null; note: string | null }) {
  return (
    <SettingsForm action={saveReturnsAction} listingId={listingId} submit="Save Returns" testId="settings-returns">
      <fieldset className="flex flex-wrap gap-3">
        <legend className="mb-1 w-full font-subhead text-xs font-semibold text-charcoal">
          Return Policy
        </legend>
        {RETURN_POLICIES.map((p) => (
          <label
            key={p}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-charcoal/20 bg-white px-4 font-subhead text-sm font-semibold text-brand-black has-[:checked]:border-amber-gold has-[:checked]:bg-amber-50"
          >
            <input type="radio" name="return_policy" value={p} defaultChecked={policy === p} required className="accent-amber-gold" />
            {RETURN_POLICY_LABELS[p]}
          </label>
        ))}
      </fieldset>
      <label htmlFor="return_note" className={LABEL}>
        Return Note
        <OptionalTag surface="kit" />
      </label>
      <CountedArea
        id="return_note"
        name="return_note"
        max={RETURN_NOTE_MAX}
        rows={3}
        defaultValue={note ?? ''}
        placeholder="Unused items in their original packaging. Shoppers pay return shipping."
      />
      <p className="font-body text-xs text-charcoal-soft">
        Shoppers see this on your products. A note on one product shows in place of this one.
      </p>
    </SettingsForm>
  )
}

// ─── Shipping profiles ──────────────────────────────────────────────────────

export interface SettingsProfile {
  id: string
  name: string
  base_cents: number
  additional_item_cents: number
  free_over_cents: number | null
  processing_days_min: number
  processing_days_max: number
  is_default: boolean
}

const dollars = (cents: number | null) => (cents === null ? '' : (cents / 100).toFixed(2))

function ProfileFields({ profile, idPrefix }: { profile: SettingsProfile | null; idPrefix: string }) {
  const id = (k: string) => `${idPrefix}-${k}`
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label htmlFor={id('name')} className={LABEL}>
          Profile Name
        </label>
        <input id={id('name')} name="name" required maxLength={80} defaultValue={profile?.name ?? ''} placeholder="Standard Shipping" className={INPUT} />
      </div>
      <div>
        <label htmlFor={id('base')} className={LABEL}>
          First Item Cost in Dollars
          <OptionalTag surface="kit" />
        </label>
        <input id={id('base')} name="base" inputMode="decimal" defaultValue={dollars(profile?.base_cents ?? null)} placeholder="0 for free" className={INPUT} />
      </div>
      <div>
        <label htmlFor={id('additional')} className={LABEL}>
          Each Extra Item Cost in Dollars
          <OptionalTag surface="kit" />
        </label>
        <input
          id={id('additional')}
          name="additional"
          inputMode="decimal"
          defaultValue={dollars(profile?.additional_item_cents ?? null)}
          placeholder="0"
          className={INPUT}
        />
      </div>
      <div>
        <label htmlFor={id('days_min')} className={LABEL}>
          Fewest Days to Ship
          <OptionalTag surface="kit" />
        </label>
        <input id={id('days_min')} name="days_min" type="number" min={1} max={10} defaultValue={profile?.processing_days_min ?? 1} className={INPUT} />
      </div>
      <div>
        <label htmlFor={id('days_max')} className={LABEL}>
          Most Days to Ship
          <OptionalTag surface="kit" />
        </label>
        <input id={id('days_max')} name="days_max" type="number" min={1} max={10} defaultValue={profile?.processing_days_max ?? 3} className={INPUT} />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor={id('free_over')} className={LABEL}>
          Free Shipping on Orders Over
          <OptionalTag surface="kit" />
        </label>
        <input
          id={id('free_over')}
          name="free_over"
          inputMode="decimal"
          defaultValue={dollars(profile?.free_over_cents ?? null)}
          placeholder="Leave blank for none"
          className={INPUT}
        />
      </div>
    </div>
  )
}

export function AddProfileForm({ listingId, first }: { listingId: string; first: boolean }) {
  return (
    <details className="group rounded-xl border border-dashed border-charcoal/20 bg-white" data-testid="settings-add-profile" open={first}>
      <summary className="flex min-h-[52px] cursor-pointer list-none items-center px-4 font-subhead text-sm font-bold text-brand-black">
        Add a Shipping Profile
      </summary>
      <div className="border-t border-charcoal/10 p-4">
        <SettingsForm action={addShippingProfileAction} listingId={listingId} submit="Add Profile" testId="settings-add-profile-form">
          <ProfileFields profile={null} idPrefix="new-profile" />
        </SettingsForm>
      </div>
    </details>
  )
}

export function ProfileActions({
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
  return (
    <div className="space-y-3">
      <details className="rounded-xl border border-charcoal/10" data-testid="settings-profile-edit">
        <summary className="flex min-h-[44px] cursor-pointer list-none items-center px-4 font-subhead text-sm font-semibold text-brand-black">
          Edit Profile
        </summary>
        <div className="border-t border-charcoal/10 p-4">
          <SettingsForm action={updateShippingProfileAction} listingId={listingId} submit="Save Profile" testId="settings-profile-form">
            <input type="hidden" name="profile_id" value={profile.id} />
            <ProfileFields profile={profile} idPrefix={`profile-${profile.id}`} />
            <p className="font-body text-xs text-charcoal-soft">New costs apply to new orders. Orders already placed keep what the shopper paid.</p>
          </SettingsForm>
        </div>
      </details>
      <div className="flex flex-wrap items-start gap-3">
        {!profile.is_default && (
          <SettingsForm
            action={setDefaultShippingProfileAction}
            listingId={listingId}
            submit="Make Default"
            style={QUIET}
            testId="settings-profile-default"
            className="space-y-0"
          >
            <input type="hidden" name="profile_id" value={profile.id} />
          </SettingsForm>
        )}
        <details className="min-w-0 flex-1" data-testid="settings-profile-delete">
          <summary className="inline-flex min-h-[44px] cursor-pointer list-none items-center rounded-full px-3 font-subhead text-sm font-semibold text-red-700 hover:bg-red-50">
            Delete Profile
          </summary>
          <div className="mt-2 rounded-xl border border-red-200 bg-red-50/40 p-4">
            {productsUsing > 0 && others.length === 0 ? (
              <p className="font-body text-sm text-charcoal">
                {productsUsing === 1 ? '1 product uses' : `${productsUsing} products use`} this profile. Add another shipping profile first, then delete this one.
              </p>
            ) : (
              <SettingsForm
                action={deleteShippingProfileAction}
                listingId={listingId}
                submit="Delete This Profile"
                style={DANGER}
                testId="settings-profile-delete-form"
              >
                <input type="hidden" name="profile_id" value={profile.id} />
                {productsUsing > 0 ? (
                  <>
                    <label htmlFor={`move-${profile.id}`} className={LABEL}>
                      Move Its {productsUsing === 1 ? '1 Product' : `${productsUsing} Products`} To
                    </label>
                    <select id={`move-${profile.id}`} name="move_to" required className={INPUT} defaultValue={others[0]?.id}>
                      {others.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                  </>
                ) : (
                  <p className="font-body text-sm text-charcoal">No products use this profile.</p>
                )}
              </SettingsForm>
            )}
          </div>
        </details>
      </div>
    </div>
  )
}
