'use client'

// Ticket 211: add or edit a product on a directory brand: department and type,
// the brand's price range, a size line and a photo.

import { useState } from 'react'
import { useRouter } from 'next/navigation'

import {
  DEPARTMENT_LABELS,
  DEPARTMENT_TYPES,
  PRODUCT_DEPARTMENTS,
  isProductDepartment,
} from '@/lib/marketplace/departments'
import { dollarsToCents } from '@/lib/marketplace/directorySchema'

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

export type DirectoryProductValues = {
  name: string
  description: string
  image_path: string | null
  department: string
  product_type: string
  price_low: string
  price_high: string
  size_text: string
  status: 'draft' | 'listed' | 'hidden'
}

export const EMPTY_DIRECTORY_PRODUCT: DirectoryProductValues = {
  name: '',
  description: '',
  image_path: null,
  department: '',
  product_type: '',
  price_low: '',
  price_high: '',
  size_text: '',
  status: 'draft',
}

export function DirectoryProductForm({
  brandId,
  productId,
  initial,
}: {
  brandId: string
  productId?: string
  initial: DirectoryProductValues
}) {
  const router = useRouter()
  const [v, setV] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const set = <K extends keyof DirectoryProductValues>(key: K, value: DirectoryProductValues[K]) =>
    setV((prev) => ({ ...prev, [key]: value }))

  const types = isProductDepartment(v.department) ? DEPARTMENT_TYPES[v.department] : []

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const low = dollarsToCents(v.price_low)
    const high = dollarsToCents(v.price_high || v.price_low)
    const local: Record<string, string> = {}
    if (!Number.isFinite(low)) local.price_low_cents = 'Enter a price like 4.99.'
    if (!Number.isFinite(high)) local.price_high_cents = 'Enter a price like 6.99.'
    if (Object.keys(local).length) {
      setErrors(local)
      setError('Please fix the errors below.')
      return
    }

    setBusy(true)
    setError(null)
    setErrors({})
    const body = {
      brand_id: brandId,
      name: v.name,
      description: v.description,
      image_path: v.image_path,
      department: v.department,
      product_type: v.product_type,
      price_low_cents: low,
      price_high_cents: high,
      size_text: v.size_text,
      status: v.status,
    }
    try {
      const { status, json } = productId
        ? await sendJson(`/api/admin/directory/products/${productId}`, 'PATCH', body)
        : await sendJson('/api/admin/directory/products', 'POST', body)
      if (status >= 400) {
        setError(json.error ?? 'Could not save the product.')
        setErrors(json.fieldErrors ?? {})
        return
      }
      router.push(`/admin/marketplace/directory/${brandId}`)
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

      <Field id="dp-name" label="Product Name" error={errors.name}>
        <input id="dp-name" className={inputCls} value={v.name} onChange={(e) => set('name', e.target.value)} />
      </Field>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="dp-department" label="Department" error={errors.department}>
          <select
            id="dp-department"
            className={inputCls}
            value={v.department}
            onChange={(e) => setV((prev) => ({ ...prev, department: e.target.value, product_type: '' }))}
          >
            <option value="">Choose…</option>
            {PRODUCT_DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {DEPARTMENT_LABELS[d]}
              </option>
            ))}
          </select>
        </Field>
        <Field id="dp-type" label="Type" error={errors.product_type}>
          <select
            id="dp-type"
            className={inputCls}
            value={v.product_type}
            disabled={types.length === 0}
            onChange={(e) => set('product_type', e.target.value)}
          >
            <option value="">{types.length ? 'Choose…' : 'Pick a department first'}</option>
            {types.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field id="dp-low" label="Lowest Price ($)" error={errors.price_low_cents}>
          <input
            id="dp-low"
            inputMode="decimal"
            className={inputCls}
            placeholder="4.99"
            value={v.price_low}
            onChange={(e) => set('price_low', e.target.value)}
          />
        </Field>
        <Field id="dp-high" label="Highest Price ($)" hint="Leave empty for one price." error={errors.price_high_cents}>
          <input
            id="dp-high"
            inputMode="decimal"
            className={inputCls}
            placeholder="6.99"
            value={v.price_high}
            onChange={(e) => set('price_high', e.target.value)}
          />
        </Field>
        <Field id="dp-size" label="Size" hint="For example: 5 oz." error={errors.size_text}>
          <input id="dp-size" className={inputCls} value={v.size_text} onChange={(e) => set('size_text', e.target.value)} />
        </Field>
      </div>

      <Field id="dp-description" label="Description" error={errors.description}>
        <textarea
          id="dp-description"
          rows={3}
          className={textareaCls}
          value={v.description}
          onChange={(e) => set('description', e.target.value)}
        />
      </Field>

      <PhotoField
        id="dp-photo"
        label="Photo"
        kind="product"
        value={v.image_path}
        onChange={(p) => set('image_path', p)}
      />

      <Field id="dp-status" label="Status" hint="Listed products show only while the brand is Listed." error={errors.status}>
        <StatusSelect id="dp-status" value={v.status} onChange={(s) => set('status', s)} />
      </Field>

      <button type="submit" disabled={busy} className={buttonCls}>
        {busy ? 'Saving…' : productId ? 'Save Product' : 'Add Product'}
      </button>
    </form>
  )
}
