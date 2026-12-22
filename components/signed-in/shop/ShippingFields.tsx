'use client'

import { Field, fieldClass, type FieldErrors } from '@/components/signed-in/shop/ShopForm'
import { dollarsToCents } from '@/lib/marketplace/directorySchema'

export interface ShippingStart {
  name: string
  base: string
  additional: string
  daysMin: number
  daysMax: number
  freeOver?: string
}

const val = (fd: FormData, k: string) => fd.get(k)?.toString().trim() ?? ''

/** The same rules as parseShippingProfileForm and parseShippingProfileEdit, one message per field. */
export function shippingErrors(prefix: string) {
  return (fd: FormData): FieldErrors => {
    const out: FieldErrors = {}
    const name = val(fd, 'name')
    if (!name || name.length > 80) out[`${prefix}-name`] = 'Name this shipping profile.'
    for (const k of ['base', 'additional'] as const) {
      const v = val(fd, k)
      if (v && !Number.isFinite(dollarsToCents(v)))
        out[`${prefix}-${k}`] = 'Enter a cost like 5 or 5.50.'
    }
    const min = Number(val(fd, 'days_min') || '1')
    const max = Number(val(fd, 'days_max') || '3')
    const day = (d: number) => Number.isInteger(d) && d >= 1 && d <= 10
    if (!day(min)) out[`${prefix}-days_min`] = 'Pick 1 to 10 days.'
    if (!day(max)) out[`${prefix}-days_max`] = 'Pick 1 to 10 days.'
    else if (day(min) && min > max)
      out[`${prefix}-days_max`] = 'Pick the same number of days as the fewest, or more.'
    const over = val(fd, 'free_over')
    if (over) {
      const cents = dollarsToCents(over)
      if (!Number.isFinite(cents) || cents <= 0)
        out[`${prefix}-free_over`] = 'Enter an amount like 50, or leave it blank.'
    }
    return out
  }
}

/** Ticket 430: one shipping profile's fields, in Shop Setup and Shop Settings. */
export function ShippingFields({
  prefix,
  start,
  errors,
}: {
  prefix: string
  start: ShippingStart
  errors: FieldErrors
}) {
  const id = (k: string) => `${prefix}-${k}`
  const money = (
    name: 'base' | 'additional' | 'free_over',
    label: string,
    hint: string,
    value: string
  ) => (
    <Field id={id(name)} label={label} hint={hint} optional error={errors[id(name)]}>
      {(p) => (
        <input
          {...p}
          name={name}
          inputMode="decimal"
          defaultValue={value}
          className={fieldClass(!!errors[id(name)])}
        />
      )}
    </Field>
  )
  const days = (name: 'days_min' | 'days_max', label: string, value: number) => (
    <Field id={id(name)} label={label} hint="1 to 10 business days." error={errors[id(name)]}>
      {(p) => (
        <input
          {...p}
          name={name}
          type="number"
          min={1}
          max={10}
          defaultValue={value}
          className={fieldClass(!!errors[id(name)])}
        />
      )}
    </Field>
  )
  return (
    <div className="grid items-start gap-4 md:grid-cols-2">
      <div className="md:col-span-2">
        <Field
          id={id('name')}
          label="Profile Name"
          hint="Like “Standard Shipping”."
          error={errors[id('name')]}
        >
          {(p) => (
            <input
              {...p}
              name="name"
              maxLength={80}
              defaultValue={start.name}
              className={fieldClass(!!errors[id('name')])}
            />
          )}
        </Field>
      </div>
      {money('base', 'First Item Cost', 'In dollars. Leave it blank to ship free.', start.base)}
      {money(
        'additional',
        'Each Extra Item Cost',
        'In dollars. Leave it blank to ship extras free.',
        start.additional
      )}
      {days('days_min', 'Fewest Days to Ship', start.daysMin)}
      {days('days_max', 'Most Days to Ship', start.daysMax)}
      {start.freeOver !== undefined && (
        <div className="md:col-span-2">
          {money(
            'free_over',
            'Free Shipping on Orders Over',
            'In dollars. Leave it blank for none.',
            start.freeOver
          )}
        </div>
      )}
    </div>
  )
}
