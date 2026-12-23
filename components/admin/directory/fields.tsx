'use client'

// Ticket 211: small shared pieces for the brand directory admin forms.

import { useEffect, useRef, useState, type ReactNode } from 'react'
import Image from 'next/image'

import { ADMIN_PRIMARY } from '@/components/admin/adminClasses'
import { KIT_HINT } from '@/components/admin/refresh/form'
import {
  ErrorSummary,
  Field as KitField,
  fieldClass,
  type FieldProps,
} from '@/components/signed-in/kit/FormSection'
import { Notice } from '@/components/signed-in/kit/Notice'
import { resolveMediaPath } from '@/lib/listings/coverImage'

export interface ControlProps extends FieldProps {
  className: string
  placeholder?: string
}

/**
 * One field: the kit's Field. The hint under the label also says the example,
 * optional ones say so, and the error is tied to the control.
 */
export function Field({
  id,
  label,
  hint,
  optional,
  multiline = false,
  error,
  children,
}: {
  id: string
  label: string
  hint?: string
  optional?: boolean
  multiline?: boolean
  error?: string
  children: (props: ControlProps) => ReactNode
}) {
  return (
    <KitField id={id} label={label} hint={hint} optional={optional} error={error}>
      {(p) => children({ ...p, className: fieldClass(!!error, multiline) })}
    </KitField>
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
        <div className="flex items-center gap-4 max-md:flex-wrap">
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
          <div className="flex flex-col gap-1.5 min-w-0">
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
              className="font-body min-h-11 w-full min-w-0 content-center text-base text-ink file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-full file:border file:border-solid file:border-[#85838A] file:bg-white file:px-5 file:font-semibold file:text-ink"
            />
            {busy && (
              <p role="status" className={KIT_HINT}>
                Uploading…
              </p>
            )}
            {value && !busy && (
              <button
                type="button"
                onClick={() => onChange(null)}
                className="self-start font-subhead underline hover:text-amber min-h-11 text-base font-semibold text-amber underline-offset-4"
              >
                Remove Photo
                <span className="sr-only">, {label}</span>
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
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (message) box.current?.querySelector<HTMLElement>('[role="alert"]')?.focus()
  }, [message, errors])
  if (!message) return null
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

export const buttonCls = `inline-flex items-center justify-center disabled:opacity-60 ${ADMIN_PRIMARY}`
