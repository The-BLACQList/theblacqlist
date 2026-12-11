'use client'

// Ticket 211: small shared pieces for the brand directory admin forms.

import { useState, type ReactNode } from 'react'
import Image from 'next/image'

import { resolveMediaPath } from '@/lib/listings/coverImage'

export const inputCls =
  'w-full h-11 px-3 rounded-lg border border-charcoal/20 bg-white font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/60'
export const textareaCls =
  'w-full px-3 py-2.5 rounded-lg border border-charcoal/20 bg-white font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/60 resize-y'

export function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string
  label: string
  hint?: string
  error?: string
  children: ReactNode
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block font-subhead text-sm font-semibold text-brand-black">
        {label}
      </label>
      {hint && <p className="font-body text-xs text-charcoal-soft">{hint}</p>}
      {children}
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
    <Field id={id} label={label} hint="JPEG, PNG or WebP, up to 8 MB." error={error ?? undefined}>
      <div className="flex items-center gap-4">
        {src ? (
          <Image
            src={src}
            alt=""
            width={72}
            height={72}
            className="size-[72px] rounded-lg border border-charcoal/10 object-cover"
          />
        ) : (
          <div className="size-[72px] rounded-lg border border-dashed border-charcoal/20" aria-hidden="true" />
        )}
        <div className="flex flex-col gap-1.5">
          <input
            id={id}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void upload(file)
              e.target.value = ''
            }}
            className="font-body text-sm text-charcoal"
          />
          {busy && <p className="font-body text-xs text-charcoal-soft">Uploading…</p>}
          {value && !busy && (
            <button
              type="button"
              onClick={() => onChange(null)}
              className="self-start font-subhead text-xs text-charcoal-soft underline hover:text-amber"
            >
              Remove Photo
            </button>
          )}
        </div>
      </div>
    </Field>
  )
}

export function StatusSelect({
  id,
  value,
  onChange,
}: {
  id: string
  value: string
  onChange: (v: 'draft' | 'listed' | 'hidden') => void
}) {
  return (
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value as 'draft' | 'listed' | 'hidden')}
      className={inputCls}
    >
      <option value="draft">Draft</option>
      <option value="listed">Listed</option>
      <option value="hidden">Hidden</option>
    </select>
  )
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 font-body text-sm text-red-700">
      {message}
    </p>
  )
}

export const buttonCls =
  'inline-flex h-11 items-center justify-center rounded-lg bg-brand-black px-5 font-subhead text-sm font-semibold text-white hover:bg-charcoal disabled:opacity-60'
