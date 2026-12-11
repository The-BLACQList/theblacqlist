'use client'

// Ticket 211: add or edit a directory brand. A brand can't be Listed without a
// source link and note; the server answers 422 SOURCE_REQUIRED and this form
// shows why.

import { useState } from 'react'
import { useRouter } from 'next/navigation'

import {
  Field,
  FormError,
  PhotoField,
  StatusSelect,
  buttonCls,
  inputCls,
  sendJson,
  textareaCls,
} from './fields'

export type BrandFormValues = {
  name: string
  website_url: string
  city: string
  state: string
  description: string
  logo_path: string | null
  source_url: string
  source_note: string
  status: 'draft' | 'listed' | 'hidden'
}

export const EMPTY_BRAND: BrandFormValues = {
  name: '',
  website_url: '',
  city: '',
  state: '',
  description: '',
  logo_path: null,
  source_url: '',
  source_note: '',
  status: 'draft',
}

export function BrandForm({ brandId, initial }: { brandId?: string; initial: BrandFormValues }) {
  const router = useRouter()
  const [v, setV] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState(false)

  const set = <K extends keyof BrandFormValues>(key: K, value: BrandFormValues[K]) => {
    setV((prev) => ({ ...prev, [key]: value }))
    setSaved(false)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setErrors({})
    try {
      const { status, json } = brandId
        ? await sendJson(`/api/admin/directory/brands/${brandId}`, 'PATCH', v)
        : await sendJson('/api/admin/directory/brands', 'POST', v)
      if (status >= 400) {
        setError(json.error ?? 'Could not save the brand.')
        setErrors(json.fieldErrors ?? {})
        return
      }
      if (!brandId && json.id) {
        router.push(`/admin/marketplace/directory/${json.id}`)
        return
      }
      setSaved(true)
      router.refresh()
    } catch {
      setError('Could not reach the server. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <FormError message={error} />

      <Field id="brand-name" label="Brand Name" error={errors.name}>
        <input id="brand-name" className={inputCls} value={v.name} onChange={(e) => set('name', e.target.value)} />
      </Field>

      <Field id="brand-website" label="Website" error={errors.website_url}>
        <input
          id="brand-website"
          type="url"
          className={inputCls}
          placeholder="https://"
          value={v.website_url}
          onChange={(e) => set('website_url', e.target.value)}
        />
      </Field>

      <div className="grid grid-cols-[1fr_120px] gap-3">
        <Field id="brand-city" label="City" error={errors.city}>
          <input id="brand-city" className={inputCls} value={v.city} onChange={(e) => set('city', e.target.value)} />
        </Field>
        <Field id="brand-state" label="State" error={errors.state}>
          <input id="brand-state" className={inputCls} value={v.state} onChange={(e) => set('state', e.target.value)} />
        </Field>
      </div>

      <Field id="brand-description" label="About the Brand" error={errors.description}>
        <textarea
          id="brand-description"
          rows={3}
          className={textareaCls}
          value={v.description}
          onChange={(e) => set('description', e.target.value)}
        />
      </Field>

      <PhotoField id="brand-logo" label="Logo" kind="logo" value={v.logo_path} onChange={(p) => set('logo_path', p)} />

      <fieldset className="space-y-4 rounded-lg border border-charcoal/10 p-4">
        <legend className="px-1 font-subhead text-sm font-semibold text-brand-black">Source</legend>
        <p className="font-body text-xs text-charcoal-soft">
          Where we learned this brand is Black-owned. Both are needed before the brand can be Listed.
        </p>
        <Field id="brand-source-url" label="Source Link" error={errors.source_url}>
          <input
            id="brand-source-url"
            type="url"
            className={inputCls}
            placeholder="https://"
            value={v.source_url}
            onChange={(e) => set('source_url', e.target.value)}
          />
        </Field>
        <Field id="brand-source-note" label="Source Note" hint="For example: founder interview, 2024." error={errors.source_note}>
          <textarea
            id="brand-source-note"
            rows={2}
            className={textareaCls}
            value={v.source_note}
            onChange={(e) => set('source_note', e.target.value)}
          />
        </Field>
      </fieldset>

      <Field id="brand-status" label="Status" hint="Only Listed brands can be seen on the site." error={errors.status}>
        <StatusSelect id="brand-status" value={v.status} onChange={(s) => set('status', s)} />
      </Field>

      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy} className={buttonCls}>
          {busy ? 'Saving…' : brandId ? 'Save Brand' : 'Add Brand'}
        </button>
        {saved && (
          <p role="status" className="font-body text-sm text-charcoal-soft">
            Saved.
          </p>
        )}
      </div>
    </form>
  )
}
