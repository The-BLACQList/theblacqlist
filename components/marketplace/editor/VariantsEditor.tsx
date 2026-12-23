'use client'

// Ticket 222: options and the variant rows they make. Up to 2 options, such as
// Size and Colour; each combination is a row with its own price, SKU, stock and
// Active switch. With no options there is 1 row, the product itself.
// The rows go to the server as JSON in the `options` and `variants` fields.
//
// Redesign B (2026-12-15): a product with no options shows plain Price and
// Stock fields instead of a 1-row table. SKU shows only when the seller turns
// it on under More Options, and Low Stock Alert lives there too.

import { useEffect, useMemo, useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'

import { OPTIONS_MAX, OPTION_VALUES_MAX, variantLabel } from '@/lib/marketplace/productSchema'
import { OptionalTag } from '@/components/forms/Field'
import { cn } from '@/lib/utils'
import { FieldErrorText } from '@/components/signed-in/shop/FieldErrorText'
import { Switch } from '@/components/signed-in/kit/Switch'
import { N_CHECK, N_HINT, N_INPUT, N_LABEL, N_LINK } from '@/components/signed-in/shop/look'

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

const inputCls = cn(
  'w-full h-9 border font-body placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold',
  N_INPUT
)
const badCls = 'border-2 border-[#9E2A2A]'
const labelCls = cn('block font-subhead', N_LABEL)
const optionLabelCls = cn('block font-subhead', N_LABEL)
const hintCls = N_HINT
/** On a phone each variant is its own block: no table to scroll. */
const cellCls =
  'px-3 @max-2xl:block @max-2xl:w-full @max-2xl:p-0 @max-2xl:before:mb-1 @max-2xl:before:block @max-2xl:before:font-subhead @max-2xl:before:text-sm @max-2xl:before:text-charcoal @max-2xl:before:content-[attr(data-label)]'
const tickCls = 'grid size-11 cursor-pointer place-items-center'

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

  // Founder walk 2026-12-17: Enter did nothing in Choices and the rows only
  // showed on blur, so it was a guess. Enter, a comma or leaving the box now
  // applies them. A comma applies the finished choices before it and keeps
  // what is being typed, so S and M show while L is still going in.
  function applyChoices(i: number, raw: string, finished: boolean) {
    const done = finished ? raw : raw.slice(0, raw.lastIndexOf(',') + 1)
    changeOptions(
      options.map((x, j) => (j === i ? { ...x, values: splitValues(done) } : x)),
      drafts.map((d, j) => (j === i ? (finished ? splitValues(raw).join(', ') : raw) : d))
    )
  }

  // A new option's fields open below the Add button and take focus, which also
  // scrolls them into view on a phone.
  const focusNext = useRef<number | null>(null)
  useEffect(() => {
    if (focusNext.current === null) return
    const el = document.getElementById(`option-name-${focusNext.current}`)
    focusNext.current = null
    el?.focus()
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [options.length])

  // New rows grow above the Choices box and push it down. Keep the box being
  // typed in on screen, since iOS Safari does not hold the scroll in place.
  useEffect(() => {
    const el = document.activeElement
    if (el instanceof HTMLElement && el.id.startsWith('option-values-')) el.scrollIntoView({ block: 'nearest' })
  }, [variants.length])

  function addOption() {
    focusNext.current = options.length
    changeOptions([...options, { name: '', values: [] }], [...drafts, ''])
  }

  function updateRow(i: number, patch: Partial<EditorVariant>) {
    setVariants((prev) => prev.map((v, j) => (j === i ? { ...v, ...patch } : v)))
  }

  const tracksStock = variants.some((v) => v.stock_mode === 'tracked')
  const active = variants.filter((v) => v.is_active)
  const priceReady = active.length > 0 && active.every((v) => priceLooksValid(v.price))
  useEffect(() => onPriceReady?.(priceReady), [priceReady, onPriceReady])
  useEffect(() => onTracksStock?.(tracksStock), [tracksStock, onTracksStock])
  // No usable options and 1 row: plain fields, no table. An option still being
  // typed keeps the plain fields, so a lone "Default" row never shows.
  const simple = usable.length === 0 && variants.length === 1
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

      {/* Founder walk 2026-12-18: the item comes first. Its price row stays on
          top and turns into the size rows in the same spot, with the Add form
          under it, so it is clear what the sizes belong to. */}
      {simple && only && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2" data-variants-simple>
          <div className="space-y-1">
            <label htmlFor="variant-0-price" className={labelCls}>
              Price
            </label>
            <p id="variant-0-price-hint" className={hintCls}>
              In dollars, before shipping.
            </p>
            <input
              id="variant-0-price"
              aria-required="true"
              aria-invalid={errors['variants.0'] ? true : undefined}
              aria-describedby={
                ['variant-0-price-hint', errors['variants.0'] && 'variant-0-error'].filter(Boolean).join(' ') ||
                undefined
              }
              className={cn(inputCls, 'h-10', errors['variants.0'] && badCls)}
              inputMode="decimal"
              value={only.price}
              onChange={(e) => updateRow(0, { price: e.target.value })}
            />
            <FieldErrorText id="variant-0-error" text={errors['variants.0']} className="mt-1" />
          </div>
          <div className="grid content-start gap-3">
            {only.stock_mode === 'tracked' && (
              <div className="space-y-1">
                <label htmlFor="variant-0-stock" className={labelCls}>
                  How Many You Have
                </label>
                <p id="variant-0-stock-hint" className={hintCls}>
                  Turn on Unlimited if you make to order.
                </p>
                <input
                  id="variant-0-stock"
                  aria-describedby="variant-0-stock-hint"
                  className={inputCls}
                  type="number"
                  min={0}
                  step={1}
                  value={only.quantity}
                  onChange={(e) => updateRow(0, { quantity: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
                />
              </div>
            )}
            <Switch
              id="variant-0-unlimited"
              label="Unlimited"
              sub={only.stock_mode === 'unlimited' ? 'We do not count your stock. It never shows as sold out.' : undefined}
              checked={only.stock_mode === 'unlimited'}
              onCheckedChange={(on) => updateRow(0, { stock_mode: on ? 'unlimited' : 'tracked' })}
            />
          </div>
          {showSku && (
            <div className="space-y-1">
              <label htmlFor="variant-0-sku" className={labelCls}>
                SKU
                <OptionalTag surface="kit" />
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

      {!simple && (
      <div className="overflow-x-auto @container border rounded-xl border-[#E7E6EB]">
        <table className="w-full text-left min-w-0 @max-2xl:block">
          <thead className="font-subhead text-xs bg-[#ECEBEF] text-charcoal @max-2xl:hidden">
            <tr>
              <th className="py-2 font-semibold px-3">Variant</th>
              <th className="py-2 font-semibold px-3">
                Price in Dollars
              </th>
              {showSku && (
                <th className="py-2 font-semibold px-3">
                  SKU
                  <OptionalTag surface="kit" />
                </th>
              )}
              <th className="py-2 font-semibold px-3">Stock</th>
              <th className="py-2 font-semibold px-3">Active</th>
              {productKind === 'physical' && usable.length > 0 && (
                <th className="py-2 font-semibold px-3">Looks Different</th>
              )}
            </tr>
          </thead>
          <tbody className="font-body text-base @max-2xl:block">
            {variants.map((v, i) => {
              const label = variantLabel(v)
              const error = errors[`variants.${i}`]
              return (
                <tr key={keyOf(v.option1_value, v.option2_value)} className="border-t align-top border-[#E7E6EB] @max-2xl:grid @max-2xl:gap-4 @max-2xl:p-4 @max-2xl:first:border-t-0">
                  <td className="py-2 text-brand-black px-3 font-semibold @max-2xl:block @max-2xl:p-0 @2xl:pt-5">
                    {label}
                  </td>
                  <td className={cn('py-2 w-32', cellCls)} data-label="Price in Dollars">
                    <input
                      id={`variant-${i}-price`}
                      aria-label={`Price for ${label}`}
                      aria-required="true"
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? `variant-${i}-error` : undefined}
                      className={cn(inputCls, error && badCls)}
                      inputMode="decimal"
                      value={v.price}
                      onChange={(e) => updateRow(i, { price: e.target.value })}
                    />
                    <FieldErrorText id={`variant-${i}-error`} text={error} className="mt-1" />
                  </td>
                  {showSku && (
                    <td className={cn('py-2 w-32', cellCls)} data-label="SKU · Optional">
                      <input
                        aria-label={`SKU for ${label}`}
                        className={cn(inputCls, '@2xl:min-w-32')}
                        maxLength={64}
                        value={v.sku}
                        onChange={(e) => updateRow(i, { sku: e.target.value })}
                      />
                    </td>
                  )}
                  <td className={cn('py-2 w-44', cellCls)} data-label="Stock">
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Stock for ${label}`}
                        className={cn(inputCls, '@2xl:min-w-32')}
                        value={v.stock_mode}
                        onChange={(e) => updateRow(i, { stock_mode: e.target.value as EditorVariant['stock_mode'] })}
                      >
                        <option value="tracked">Count</option>
                        <option value="unlimited">Unlimited</option>
                      </select>
                      {v.stock_mode === 'tracked' && (
                        <input
                          aria-label={`Quantity for ${label}`}
                          className={`${inputCls} w-24`}
                          type="number"
                          min={0}
                          step={1}
                          value={v.quantity}
                          onChange={(e) => updateRow(i, { quantity: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
                        />
                      )}
                    </div>
                  </td>
                  <td className={cn('py-2', cellCls)} data-label="Active">
                    <label className={tickCls}>
                      <input
                        type="checkbox"
                        aria-label={`Active, ${label}`}
                        className={N_CHECK}
                        checked={v.is_active}
                        onChange={(e) => updateRow(i, { is_active: e.target.checked })}
                      />
                    </label>
                  </td>
                  {productKind === 'physical' && usable.length > 0 && (
                    <td className={cn('py-2', cellCls)} data-label="Looks Different">
                      <label className={tickCls}>
                        <input
                          type="checkbox"
                          aria-label={
                            `Looks Different, ${label}. It needs its own real photo.`
                          }
                          className={N_CHECK}
                          checked={v.looks_different}
                          onChange={(e) => updateRow(i, { looks_different: e.target.checked })}
                        />
                      </label>
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      )}
      <FieldErrorText text={errors.variants} />
      {productKind === 'physical' && usable.length > 0 && (
        <p className={hintCls}>
          Tick Looks Different when a variant needs its own photo, such as a different colour. It then needs a real
          photo of its own before you send the product for review.
        </p>
      )}

      <div className="space-y-3 @container">
        {options.length < OPTIONS_MAX && (
          <button
            type="button"
            onClick={addOption}
            className={cn('gap-1.5 font-subhead hover:underline', N_LINK)}
          >
            <Plus className="size-4" aria-hidden="true" />
            {options.length === 0 ? 'Add Sizes or Colours' : 'Add an Option'}
          </button>
        )}
        {options.map((o, i) => (
          <div key={i} className="grid grid-cols-1 sm:grid-cols-[10rem_1fr_auto] sm:items-start gap-4 @max-md:grid-cols-1">
            <div className="space-y-1">
              <label htmlFor={`option-name-${i}`} className={optionLabelCls}>
                Option {i + 1}
              </label>
              <p id={`option-name-${i}-hint`} className={hintCls}>
                Such as {i === 0 ? 'Size' : 'Colour'}.
              </p>
              <input
                id={`option-name-${i}`}
                aria-describedby={`option-name-${i}-hint`}
                className={inputCls}
                maxLength={30}
                value={o.name}
                enterKeyHint="next"
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return
                  e.preventDefault()
                  document.getElementById(`option-values-${i}`)?.focus()
                }}
                onChange={(e) =>
                  changeOptions(
                    options.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)),
                    drafts
                  )
                }
              />
            </div>
            <div className="space-y-1">
              <label htmlFor={`option-values-${i}`} className={optionLabelCls}>
                Choices, Separated by Commas
              </label>
              <p id={`option-values-${i}-hint`} className={hintCls}>
                Type a comma or press Enter after each choice. They show up above.
              </p>
              <input
                id={`option-values-${i}`}
                className={inputCls}
                value={drafts[i] ?? ''}
                aria-describedby={`option-values-${i}-hint`}
                enterKeyHint="done"
                onChange={(e) => {
                  const raw = e.target.value
                  if (raw.includes(',')) applyChoices(i, raw, false)
                  else setDrafts(drafts.map((d, j) => (j === i ? raw : d)))
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return
                  e.preventDefault()
                  applyChoices(i, e.currentTarget.value, true)
                }}
                onBlur={(e) => applyChoices(i, e.target.value, true)}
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
              className="inline-flex justify-self-start items-center gap-1 px-2 font-subhead text-xs hover:bg-charcoal/5 size-11 justify-center rounded-full text-ink sm:mt-[54px] @max-md:mt-0"
              aria-label={`Remove Option ${i + 1}`}
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </button>
          </div>
        ))}
        <FieldErrorText text={errors.options} />
      </div>

      {showLowStock && tracksStock && (
        <div className="space-y-1 max-w-xs">
          <label htmlFor="low_stock_threshold" className={labelCls}>
            Low Stock Alert
            <OptionalTag surface="kit" />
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
          <p className={hintCls}>The stock level that counts as low for each variant.</p>
          <FieldErrorText text={errors.low_stock_threshold} />
        </div>
      )}
    </fieldset>
  )
}
