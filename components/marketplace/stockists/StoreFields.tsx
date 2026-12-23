'use client'

// Ticket 213: the store a stockist row names. In a Store asks for the address
// (we place it on the map from that); Online asks for the web address.

import { useState, type ReactNode } from 'react'

import { N_CHECK, N_CHOICE, N_ERROR, N_HINT, N_INPUT, N_LABEL } from '@/components/signed-in/shop/look'
import { cn } from '@/lib/utils'

const inputCls = cn(
  'w-full h-10 border font-body placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/60',
  N_INPUT,
  'aria-[invalid=true]:border-2 aria-[invalid=true]:border-[#9E2A2A]'
)

function Field({
  id,
  label,
  hint,
  optional = false,
  error,
  children,
}: {
  id: string
  label: string
  /** Words under the label. */
  hint?: string
  optional?: boolean
  error?: string
  children: ReactNode
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className={cn('block font-subhead', N_LABEL)}>
        {label}
        {optional && <span className="font-normal text-charcoal"> · Optional</span>}
      </label>
      {hint && (
        <p id={`${id}-hint`} className={N_HINT}>
          {hint}
        </p>
      )}
      {children}
      {error && (
        <p id={`${id}-error`} className={N_ERROR}>
          {error}
        </p>
      )}
    </div>
  )
}

export function StoreFields({ idPrefix, errors = {} }: { idPrefix: string; errors?: Record<string, string> }) {
  const [kind, setKind] = useState<'physical' | 'online'>('physical')
  const id = (f: string) => `${idPrefix}-${f}`
  const bad = (f: string) => (errors[f] ? true : undefined)
  const says = (f: string, hint = false) =>
    ([hint && `${id(f)}-hint`, errors[f] && `${id(f)}-error`].filter(Boolean).join(' ')) || undefined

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
          <label key={value} className={cn('inline-flex items-center font-body', N_CHOICE)}>
            <input
              type="radio"
              name="kind"
              value={value}
              checked={kind === value}
              onChange={() => setKind(value)}
              className={N_CHECK}
            />
            {label}
          </label>
        ))}
      </fieldset>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field id={id('name')} label="Store Name" hint="Such as Kroger Ponce de Leon." error={errors.name}>
          <input id={id('name')} name="name" aria-describedby={says('name', true)} aria-invalid={bad('name')} className={inputCls} />
        </Field>
        <Field id={id('banner')} label="Chain" optional hint="Such as Kroger." error={errors.banner}>
          <input id={id('banner')} name="banner" aria-describedby={says('banner', true)} className={inputCls} />
        </Field>
      </div>

      {kind === 'physical' ? (
        <>
          <Field id={id('address')} label="Street Address" error={errors.address}>
            <input id={id('address')} name="address" aria-describedby={says('address')} autoComplete="off" aria-invalid={bad('address')} className={inputCls} />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[2fr_1fr_1fr]">
            <Field id={id('city')} label="City" hint="Such as Atlanta." error={errors.city}>
              <input id={id('city')} name="city" aria-describedby={says('city', true)} aria-invalid={bad('city')} className={inputCls} />
            </Field>
            <Field id={id('state')} label="State" hint="Such as GA." error={errors.state}>
              <input id={id('state')} name="state" aria-describedby={says('state', true)} maxLength={2} aria-invalid={bad('state')} className={inputCls} />
            </Field>
            <Field id={id('zip')} label="ZIP Code" hint="Such as 30303." error={errors.zip}>
              <input id={id('zip')} name="zip" aria-describedby={says('zip', true)} inputMode="numeric" maxLength={10} aria-invalid={bad('zip')} className={inputCls} />
            </Field>
          </div>
        </>
      ) : (
        <Field id={id('url')} label="Web Address" hint="It starts with https." error={errors.url}>
          <input id={id('url')} name="url" aria-describedby={says('url', true)} type="url" aria-invalid={bad('url')} className={inputCls} />
        </Field>
      )}
    </div>
  )
}
