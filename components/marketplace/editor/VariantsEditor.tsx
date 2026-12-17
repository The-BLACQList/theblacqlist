'use client'

// Ticket 222: options and the variant rows they make. Up to 2 options, such as
// Size and Colour; each combination is a row with its own price, SKU, stock and
// Active switch. With no options there is 1 row, the product itself.
// The rows go to the server as JSON in the `options` and `variants` fields.
//
// Redesign B (2026-12-15): a product with no options shows plain Price and
// Stock fields instead of a 1-row table. SKU shows only when the seller turns
// it on under More Options, and Low Stock Alert lives there too.

import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'

import { OPTIONS_MAX, OPTION_VALUES_MAX, variantLabel } from '@/lib/marketplace/productSchema'
import { OptionalTag, RequiredTag } from '@/components/forms/Field'
import { cn } from '@/lib/utils'

export interface EditorOption {
  name: string
  values: string[]
}

export interface EditorVariant {
  id?: string
  option1_value: string | null
  option2_value: string | null
  price: string
  sku: string
  stock_mode: 'tracked' | 'unlimited'
  quantity: number
  is_active: boolean
  looks_different: boolean
}

const inputCls =
  'w-full h-9 rounded-lg border border-charcoal/20 bg-white px-2 font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold'

const keyOf = (a: string | null, b: string | null) => `${a ?? ''}\u0000${b ?? ''}`

/** A price the server takes: a number above 0, with at most 2 decimals. */
export function priceLooksValid(raw: string): boolean {
  const v = raw.trim().replace(/^\$/, '')
  return /^\d+(\.\d{1,2})?$/.test(v) && Number(v) > 0
}

function splitValues(raw: string): string[] {
  return [...new Set(raw.split(',').map((v) => v.trim().slice(0, 30)).filter(Boolean))].slice(0, OPTION_VALUES_MAX)
}

/** Every combination of the option values, keeping rows the seller already filled in. */
export function buildVariants(options: EditorOption[], previous: EditorVariant[]): EditorVariant[] {
  const byKey = new Map(previous.map((v) => [keyOf(v.option1_value, v.option2_value), v]))
  const first = options[0]?.values.length ? options[0].values : [null]
  const second = options[1]?.values.length ? options[1].values : [null]
  const base = previous[0]
  const rows: EditorVariant[] = []
  for (const a of first) {
    for (const b of second) {
      const kept = byKey.get(keyOf(a, b))
      rows.push(
        kept ?? {
          option1_value: a,
          option2_value: b,
          price: base?.price ?? '',
          sku: '',
          stock_mode: base?.stock_mode ?? 'tracked',
          quantity: 0,
          is_active: true,
          looks_different: false,
        }
      )
    }
  }
  return rows
}

export function VariantsEditor({
  productKind,
  initialOptions,
  initialVariants,
  defaultLowStock,
  errors,
  showSku = true,
  showLowStock = true,
  onPriceReady,
  onTracksStock,
}: {
  productKind: 'physical' | 'digital'
  initialOptions: EditorOption[]
  initialVariants: EditorVariant[]
  defaultLowStock: number | null
  errors: Partial<Record<string, string>>
  /** The SKU column. Redesign B keeps it behind a More Options switch. */
  showSku?: boolean
  /** Low Stock Alert under the rows. Redesign B moves it to More Options. */
  showLowStock?: boolean
  /** Told whether every active row has a price the server will take. */
  onPriceReady?: (ready: boolean) => void
  /** Told whether any row counts its stock. */
  onTracksStock?: (tracks: boolean) => void
}) {
  const [options, setOptions] = useState<EditorOption[]>(initialOptions)
  const [drafts, setDrafts] = useState<string[]>(initialOptions.map((o) => o.values.join(', ')))
  const [variants, setVariants] = useState<EditorVariant[]>(() => buildVariants(initialOptions, initialVariants))

  // Only options with a name and at least 1 value make rows.
  const usable = useMemo(() => options.filter((o) => o.name.trim() && o.values.length), [options])

  function changeOptions(next: EditorOption[], nextDrafts: string[]) {
    setOptions(next)
    setDrafts(nextDrafts)
    setVariants((prev) => buildVariants(next.filter((o) => o.name.trim() && o.values.length), prev))
  }

  function updateRow(i: number, patch: Partial<EditorVariant>) {
    setVariants((prev) => prev.map((v, j) => (j === i ? { ...v, ...patch } : v)))
  }

  const tracksStock = variants.some((v) => v.stock_mode === 'tracked')
  const active = variants.filter((v) => v.is_active)
  const priceReady = active.length > 0 && active.every((v) => priceLooksValid(v.price))
  useEffect(() => onPriceReady?.(priceReady), [priceReady, onPriceReady])
  useEffect(() => onTracksStock?.(tracksStock), [tracksStock, onTracksStock])
  // No options and 1 row: plain fields, no table.
  const simple = options.length === 0 && variants.length === 1
  const only = variants[0]
  const json = {
    options: JSON.stringify(usable.map((o) => ({ name: o.name.trim(), values: o.values }))),
    variants: JSON.stringify(
      variants.map((v) => ({
        ...(v.id ? { id: v.id } : {}),
        option1_value: v.option1_value,
        option2_value: v.option2_value,
        price: v.price,
        sku: v.sku.trim() || null,
        stock_mode: v.stock_mode,
        quantity: v.stock_mode === 'unlimited' ? 0 : v.quantity,
        is_active: v.is_active,
        looks_different: v.looks_different,
      }))
    ),
  }

  return (
    // min-w-0: a fieldset will not shrink below its content by default, so on a
    // phone the wide variants table stretched the whole editor past the screen.
    <fieldset className="min-w-0 space-y-4">
      <legend className="sr-only">Price, Options and Stock</legend>
      <input type="hidden" name="options" value={json.options} />
      <input type="hidden" name="variants" value={json.variants} />

      {simple && only && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2" data-variants-simple>
          <div className="space-y-1">
            <label htmlFor="variant-0-price" className="block font-subhead text-sm font-semibold text-brand-black">
              Price $<RequiredTag />
            </label>
            <input
              id="variant-0-price"
              aria-required="true"
              aria-invalid={errors['variants.0'] ? true : undefined}
              aria-describedby={errors['variants.0'] ? 'variant-0-error' : undefined}
              className={cn(inputCls, 'h-10', errors['variants.0'] && 'border-red-400')}
              inputMode="decimal"
              value={only.price}
              placeholder="0.00"
              onChange={(e) => updateRow(0, { price: e.target.value })}
            />
            {errors['variants.0'] && (
              <p id="variant-0-error" role="alert" className="mt-1 text-xs text-red-600">
                {errors['variants.0']}
              </p>
            )}
          </div>
          <div className="space-y-1">
            <label htmlFor="variant-0-stock" className="block font-subhead text-sm font-semibold text-brand-black">
              Stock
            </label>
            <div className="flex items-center gap-2">
              <select
                id="variant-0-stock"
                className={cn(inputCls, 'h-10')}
                value={only.stock_mode}
                onChange={(e) => updateRow(0, { stock_mode: e.target.value as EditorVariant['stock_mode'] })}
              >
                <option value="tracked">Count It</option>
                <option value="unlimited">Unlimited</option>
              </select>
              {only.stock_mode === 'tracked' && (
                <input
                  aria-label="How Many You Have"
                  className={cn(inputCls, 'h-10 w-24')}
                  type="number"
                  min={0}
                  step={1}
                  value={only.quantity}
                  onChange={(e) => updateRow(0, { quantity: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
                />
              )}
            </div>
          </div>
          {showSku && (
            <div className="space-y-1">
              <label htmlFor="variant-0-sku" className="block font-subhead text-sm font-semibold text-brand-black">
                SKU
                <OptionalTag />
              </label>
              <input
                id="variant-0-sku"
                className={cn(inputCls, 'h-10')}
                maxLength={64}
                value={only.sku}
                onChange={(e) => updateRow(0, { sku: e.target.value })}
              />
            </div>
          )}
        </div>
      )}

      <div className="space-y-3">
        {options.map((o, i) => (
          <div key={i} className="grid grid-cols-1 gap-2 sm:grid-cols-[10rem_1fr_auto] sm:items-end">
            <div className="space-y-1">
              <label htmlFor={`option-name-${i}`} className="block font-subhead text-xs font-semibold text-brand-black">
                Option {i + 1}
              </label>
              <input
                id={`option-name-${i}`}
                className={inputCls}
                maxLength={30}
                value={o.name}
                placeholder={i === 0 ? 'Size' : 'Colour'}
                onChange={(e) =>
                  changeOptions(
                    options.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)),
                    drafts
                  )
                }
              />
            </div>
            <div className="space-y-1">
              <label htmlFor={`option-values-${i}`} className="block font-subhead text-xs font-semibold text-brand-black">
                Choices, Separated by Commas
              </label>
              <input
                id={`option-values-${i}`}
                className={inputCls}
                value={drafts[i] ?? ''}
                placeholder={i === 0 ? 'Small, Medium, Large' : 'Black, Gold'}
                onChange={(e) => setDrafts(drafts.map((d, j) => (j === i ? e.target.value : d)))}
                onBlur={(e) =>
                  changeOptions(
                    options.map((x, j) => (j === i ? { ...x, values: splitValues(e.target.value) } : x)),
                    drafts.map((d, j) => (j === i ? splitValues(e.target.value).join(', ') : d))
                  )
                }
              />
            </div>
            <button
              type="button"
              onClick={() =>
                changeOptions(
                  options.filter((_, j) => j !== i),
                  drafts.filter((_, j) => j !== i)
                )
              }
              className="inline-flex h-9 items-center gap-1 rounded-lg px-2 font-subhead text-xs text-charcoal-soft hover:bg-charcoal/5"
              aria-label={`Remove Option ${i + 1}`}
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </button>
          </div>
        ))}
        {errors.options && (
          <p role="alert" className="font-body text-xs text-red-600">
            {errors.options}
          </p>
        )}
        {options.length < OPTIONS_MAX && (
          <button
            type="button"
            onClick={() => changeOptions([...options, { name: '', values: [] }], [...drafts, ''])}
            className="inline-flex items-center gap-1.5 font-subhead text-sm font-semibold text-brand-black hover:underline"
          >
            <Plus className="size-4" aria-hidden="true" />
            {options.length === 0 ? 'Add Sizes or Colours' : 'Add an Option'}
          </button>
        )}
      </div>

      {!simple && (
      <div className="overflow-x-auto rounded-lg border border-charcoal/10">
        <table className="w-full min-w-[40rem] text-left">
          <thead className="bg-[#f5f5f7] font-subhead text-xs text-charcoal-soft">
            <tr>
              <th className="px-2 py-2 font-semibold">Variant</th>
              <th className="px-2 py-2 font-semibold">
                Price $<RequiredTag />
              </th>
              {showSku && (
                <th className="px-2 py-2 font-semibold">
                  SKU<OptionalTag />
                </th>
              )}
              <th className="px-2 py-2 font-semibold">Stock</th>
              <th className="px-2 py-2 font-semibold">Active</th>
              {productKind === 'physical' && usable.length > 0 && (
                <th className="px-2 py-2 font-semibold">Looks Different</th>
              )}
            </tr>
          </thead>
          <tbody className="font-body text-sm">
            {variants.map((v, i) => {
              const label = variantLabel(v)
              const error = errors[`variants.${i}`]
              return (
                <tr key={keyOf(v.option1_value, v.option2_value)} className="border-t border-charcoal/10 align-top">
                  <td className="px-2 py-2 text-brand-black">
                    {label}
                  </td>
                  <td className="px-2 py-2 w-32">
                    <input
                      id={`variant-${i}-price`}
                      aria-label={`Price for ${label}`}
                      aria-required="true"
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? `variant-${i}-error` : undefined}
                      className={cn(inputCls, error && 'border-red-400')}
                      inputMode="decimal"
                      value={v.price}
                      placeholder="0.00"
                      onChange={(e) => updateRow(i, { price: e.target.value })}
                    />
                    {error && (
                      <p id={`variant-${i}-error`} role="alert" className="mt-1 text-xs text-red-600">
                        {error}
                      </p>
                    )}
                  </td>
                  {showSku && (
                    <td className="px-2 py-2 w-32">
                      <input
                        aria-label={`SKU for ${label}`}
                        className={inputCls}
                        maxLength={64}
                        value={v.sku}
                        onChange={(e) => updateRow(i, { sku: e.target.value })}
                      />
                    </td>
                  )}
                  <td className="px-2 py-2 w-44">
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Stock for ${label}`}
                        className={inputCls}
                        value={v.stock_mode}
                        onChange={(e) => updateRow(i, { stock_mode: e.target.value as EditorVariant['stock_mode'] })}
                      >
                        <option value="tracked">Count</option>
                        <option value="unlimited">Unlimited</option>
                      </select>
                      {v.stock_mode === 'tracked' && (
                        <input
                          aria-label={`Quantity for ${label}`}
                          className={`${inputCls} w-20`}
                          type="number"
                          min={0}
                          step={1}
                          value={v.quantity}
                          onChange={(e) => updateRow(i, { quantity: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
                        />
                      )}
                    </div>
                  </td>
                  <td className="px-2 py-2">
                    <input
                      type="checkbox"
                      aria-label={`${label} is for sale`}
                      className="size-4 accent-amber-gold"
                      checked={v.is_active}
                      onChange={(e) => updateRow(i, { is_active: e.target.checked })}
                    />
                  </td>
                  {productKind === 'physical' && usable.length > 0 && (
                    <td className="px-2 py-2">
                      <input
                        type="checkbox"
                        aria-label={`${label} looks different and needs its own real photo`}
                        className="size-4 accent-amber-gold"
                        checked={v.looks_different}
                        onChange={(e) => updateRow(i, { looks_different: e.target.checked })}
                      />
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      )}
      {errors.variants && (
        <p role="alert" className="font-body text-xs text-red-600">
          {errors.variants}
        </p>
      )}
      {productKind === 'physical' && usable.length > 0 && (
        <p className="font-body text-xs text-charcoal-faint">
          Tick Looks Different when a variant needs its own photo, such as a different colour. It then needs a real
          photo of its own before you send the product for review.
        </p>
      )}

      {showLowStock && tracksStock && (
        <div className="space-y-1 max-w-xs">
          <label htmlFor="low_stock_threshold" className="block font-subhead text-sm font-semibold text-brand-black">
            Low Stock Alert
            <OptionalTag />
          </label>
          <input
            id="low_stock_threshold"
            name="low_stock_threshold"
            type="number"
            min={0}
            max={1000}
            defaultValue={defaultLowStock ?? ''}
            placeholder="5"
            className={inputCls}
          />
          <p className="font-body text-xs text-charcoal-faint">The stock level that counts as low for each variant.</p>
          {errors.low_stock_threshold && (
            <p role="alert" className="font-body text-xs text-red-600">
              {errors.low_stock_threshold}
            </p>
          )}
        </div>
      )}
    </fieldset>
  )
}
