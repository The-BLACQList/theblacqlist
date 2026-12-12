'use client'

// Ticket 213: the store a stockist row names. In a Store asks for the address
// (we place it on the map from that); Online asks for the web address.

import { useState, type ReactNode } from 'react'

const inputCls =
  'w-full h-10 px-3 rounded-lg border border-charcoal/20 bg-white font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/60 aria-[invalid=true]:border-red-400'

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block font-subhead text-xs font-semibold text-brand-black">
        {label}
      </label>
      {children}
      {error && <p className="font-body text-xs text-red-600">{error}</p>}
    </div>
  )
}

export function StoreFields({ idPrefix, errors = {} }: { idPrefix: string; errors?: Record<string, string> }) {
  const [kind, setKind] = useState<'physical' | 'online'>('physical')
  const id = (f: string) => `${idPrefix}-${f}`
  const bad = (f: string) => (errors[f] ? true : undefined)

  return (
    <div className="space-y-3">
      <fieldset className="flex flex-wrap gap-4">
        <legend className="sr-only">Where Shoppers Find It</legend>
        {(
          [
            ['physical', 'In a Store'],
            ['online', 'Online'],
          ] as const
        ).map(([value, label]) => (
          <label key={value} className="inline-flex items-center gap-2 font-body text-sm text-brand-black">
            <input
              type="radio"
              name="kind"
              value={value}
              checked={kind === value}
              onChange={() => setKind(value)}
              className="accent-amber"
            />
            {label}
          </label>
        ))}
      </fieldset>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field id={id('name')} label="Store Name" error={errors.name}>
          <input id={id('name')} name="name" placeholder="Kroger Ponce de Leon" aria-invalid={bad('name')} className={inputCls} />
        </Field>
        <Field id={id('banner')} label="Chain (If Any)" error={errors.banner}>
          <input id={id('banner')} name="banner" placeholder="Kroger" className={inputCls} />
        </Field>
      </div>

      {kind === 'physical' ? (
        <>
          <Field id={id('address')} label="Street Address" error={errors.address}>
            <input id={id('address')} name="address" autoComplete="off" aria-invalid={bad('address')} className={inputCls} />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[2fr_1fr_1fr]">
            <Field id={id('city')} label="City" error={errors.city}>
              <input id={id('city')} name="city" aria-invalid={bad('city')} className={inputCls} />
            </Field>
            <Field id={id('state')} label="State" error={errors.state}>
              <input id={id('state')} name="state" maxLength={2} placeholder="GA" aria-invalid={bad('state')} className={inputCls} />
            </Field>
            <Field id={id('zip')} label="ZIP Code" error={errors.zip}>
              <input id={id('zip')} name="zip" inputMode="numeric" maxLength={10} aria-invalid={bad('zip')} className={inputCls} />
            </Field>
          </div>
        </>
      ) : (
        <Field id={id('url')} label="Web Address" error={errors.url}>
          <input id={id('url')} name="url" type="url" placeholder="https://" aria-invalid={bad('url')} className={inputCls} />
        </Field>
      )}
    </div>
  )
}
