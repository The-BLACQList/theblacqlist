'use client'

// Ticket 211: small shared pieces for the brand directory admin forms.

import { useEffect, useRef, useState, type ReactNode } from 'react'
import Image from 'next/image'

import { ADMIN_PRIMARY } from '@/components/admin/adminClasses'
import { NEW_HINT } from '@/components/admin/refresh/form'
import {
  ErrorSummary,
  Field as KitField,
  fieldClass,
  type FieldProps,
} from '@/components/signed-in/kit/FormSection'
import { Notice } from '@/components/signed-in/kit/Notice'
import { useLookNew } from '@/components/signed-in/LookNew'
import { resolveMediaPath } from '@/lib/listings/coverImage'

const inputCls =
  'w-full h-11 px-3 rounded-lg border border-charcoal/20 bg-white font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/60'
const textareaCls =
  'w-full px-3 py-2.5 rounded-lg border border-charcoal/20 bg-white font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/60 resize-y'

export interface ControlProps extends FieldProps {
  className: string
  placeholder?: string
}

/**
 * One field. Ticket 432: in the new look it is the kit's Field (the hint under
 * the label also says the example, optional ones say so, the error is tied to
 * the control); today's label, small hint and placeholder stay when it is off.
 */
export function Field({
  id,
  label,
  newLabel = label,
  hint,
  newHint = hint,
  example,
  optional,
  multiline = false,
  error,
  children,
}: {
  id: string
  label: string
  newLabel?: string
  hint?: string
  newHint?: string
  /** Today's placeholder. */
  example?: string
  optional?: boolean
  multiline?: boolean
  error?: string
  children: (props: ControlProps) => ReactNode
}) {
  const lookNew = useLookNew()
  if (lookNew)
    return (
      <KitField id={id} label={newLabel} hint={newHint} optional={optional} error={error}>
        {(p) => children({ ...p, className: fieldClass(!!error, multiline) })}
      </KitField>
    )
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block font-subhead text-sm font-semibold text-brand-black">
        {label}
      </label>
      {hint && <p className="font-body text-xs text-charcoal-soft">{hint}</p>}
      {children({ id, className: multiline ? textareaCls : inputCls, placeholder: example })}
      {error && (
        <p id={`${id}-error`} className="font-body text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}

export type SaveResponse = {
  id?: string
  error?: string
  code?: string
  fieldErrors?: Record<string, string>
}

/** Send a directory save as JSON; returns the parsed body and status. */
export async function sendJson(url: string, method: 'POST' | 'PATCH', body: unknown) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const json = (await res.json().catch(() => ({}))) as SaveResponse
  return { status: res.status, json }
}

/** One photo for a brand logo or a directory product, stored in listing-media. */
export function PhotoField({
  id,
  label,
  kind,
  value,
  onChange,
}: {
  id: string
  label: string
  kind: 'logo' | 'product'
  value: string | null
  onChange: (path: string | null) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const src = resolveMediaPath(value)

  async function upload(file: File) {
    setBusy(true)
    setError(null)
    const form = new FormData()
    form.set('file', file)
    form.set('kind', kind)
    try {
      const res = await fetch('/api/admin/directory/upload', { method: 'POST', body: form })
      const json = (await res.json().catch(() => ({}))) as { path?: string; error?: string }
      if (!res.ok || !json.path) setError(json.error ?? 'Upload failed.')
      else onChange(json.path)
    } catch {
      setError('Upload failed. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Field
      id={id}
      label={label}
      hint="JPEG, PNG or WebP, up to 8 MB."
      optional
      error={error ?? undefined}
    >
      {({ className: _box, placeholder: _none, ...p }) => (
        <div className="flex items-center gap-4 look-new:max-md:flex-wrap">
          {src ? (
            <Image
              src={src}
              alt=""
              width={72}
              height={72}
              className="size-[72px] rounded-lg border border-charcoal/10 object-cover"
            />
          ) : (
            <div
              className="size-[72px] rounded-lg border border-dashed border-charcoal/20"
              aria-hidden="true"
            />
          )}
          <div className="flex flex-col gap-1.5 look-new:min-w-0">
            <input
              {...p}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void upload(file)
                e.target.value = ''
              }}
              className="font-body text-sm text-charcoal look-new:min-h-11 look-new:w-full look-new:min-w-0 look-new:content-center look-new:text-base look-new:text-ink look-new:file:mr-3 look-new:file:min-h-11 look-new:file:cursor-pointer look-new:file:rounded-full look-new:file:border look-new:file:border-solid look-new:file:border-[#85838A] look-new:file:bg-white look-new:file:px-5 look-new:file:font-semibold look-new:file:text-ink"
            />
            {busy && (
              <p role="status" className={`font-body text-xs text-charcoal-soft ${NEW_HINT}`}>
                Uploading…
              </p>
            )}
            {value && !busy && (
              <button
                type="button"
                onClick={() => onChange(null)}
                className="self-start font-subhead text-xs text-charcoal-soft underline hover:text-amber look-new:min-h-11 look-new:text-base look-new:font-semibold look-new:text-amber look-new:underline-offset-4"
              >
                Remove Photo
                <span className="sr-only hidden look-new:inline">, {label}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </Field>
  )
}

export function StatusSelect({
  control,
  value,
  onChange,
}: {
  control: ControlProps
  value: string
  onChange: (v: 'draft' | 'listed' | 'hidden') => void
}) {
  return (
    <select
      {...control}
      value={value}
      onChange={(e) => onChange(e.target.value as 'draft' | 'listed' | 'hidden')}
    >
      <option value="draft">Draft</option>
      <option value="listed">Listed</option>
      <option value="hidden">Hidden</option>
    </select>
  )
}

/** What the server or the form refused. `fields` ties each message to its control. */
export function FormError({
  message,
  errors,
  fields,
}: {
  message: string | null
  errors: Record<string, string>
  /** The field's name to its control's id. */
  fields: Record<string, string>
}) {
  const lookNew = useLookNew()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (lookNew && message) box.current?.querySelector<HTMLElement>('[role="alert"]')?.focus()
  }, [lookNew, message, errors])
  if (!message) return null
  if (lookNew) {
    const list = Object.entries(errors)
      .filter(([name]) => fields[name])
      .map(([name, text]) => ({ id: fields[name]!, message: text }))
    return (
      <div ref={box}>
        {list.length ? (
          <ErrorSummary errors={list} />
        ) : (
          <Notice tone="problem" alert>
            {message}
          </Notice>
        )}
      </div>
    )
  }
  return (
    <p
      role="alert"
      className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 font-body text-sm text-red-700"
    >
      {message}
    </p>
  )
}

export const buttonCls = `inline-flex h-11 items-center justify-center rounded-lg bg-brand-black px-5 font-subhead text-sm font-semibold text-white hover:bg-charcoal disabled:opacity-60 ${ADMIN_PRIMARY}`
