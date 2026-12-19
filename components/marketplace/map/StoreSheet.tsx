'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Check, Clock, Flag, Loader2, Navigation, Plus, Store, X } from 'lucide-react'

import { directionsUrl } from '@/lib/listings/directions'
import { saveMyStores, useMyStores } from '@/lib/marketplace/myStores/client'
import { freshnessLine, itemsHeading, storeMeta, type MapItem, type PlacedStore } from '@/lib/marketplace/map/storeMap'

import { MAP_COPY } from './copy'

// Ticket 406: a store's sheet. On a phone it is a bottom sheet (Radix Dialog:
// focus trap, Escape and ×); from 1024px it is a card over the map's lower
// left, so the map stays in view, or right under a narrow map (the product
// page's 380px column), where a card would cover the pins. Either way focus
// goes back to the pin.

export type AddItem = (item: MapItem) => Promise<void>

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'
const pillButton = `inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 font-subhead text-xs font-semibold ${focusRing}`

type AddState = 'adding' | 'added' | 'failed'

function ItemRow({ item, onAdd }: { item: MapItem; onAdd?: AddItem }) {
  const [state, setState] = useState<AddState | undefined>()
  const line = freshnessLine(item)
  const warn = line.kind === 'stale' || line.kind === 'reported'
  const Icon = line.kind === 'reported' ? Flag : Clock

  async function add() {
    if (!onAdd) return
    setState('adding')
    try {
      await onAdd(item)
      setState('added')
    } catch {
      setState('failed')
    }
  }

  return (
    <li data-testid="store-sheet-item" data-freshness={line.kind} className="flex items-start gap-3 py-3">
      {item.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.photo} alt="" className="size-14 shrink-0 rounded-lg bg-[#f5f5f7] object-cover" />
      ) : (
        <span
          className="inline-flex size-14 shrink-0 items-center justify-center rounded-lg bg-[#f5f5f7] px-1 text-center font-body text-[10px] leading-tight text-charcoal-soft"
          aria-hidden="true"
        >
          {MAP_COPY.noPhoto}
        </span>
      )}
      <div className="min-w-0 flex-1">
        {item.href ? (
          <Link href={item.href} className={`font-subhead text-sm font-semibold text-brand-black hover:underline ${focusRing}`}>
            {item.name}
          </Link>
        ) : (
          <p className="font-subhead text-sm font-semibold text-brand-black">{item.name}</p>
        )}
        {item.priceText && <p className="font-body text-xs text-brand-black">{item.priceText}</p>}
        <p
          className={`mt-0.5 inline-flex items-center gap-1 font-body text-xs ${warn ? 'font-semibold text-amber' : 'text-charcoal-soft'}`}
        >
          {warn && <Icon className="size-3.5 shrink-0" aria-hidden="true" />}
          {line.text}
        </p>
        {state === 'failed' && (
          <p role="alert" className="font-body text-xs text-red-700">
            {MAP_COPY.addFailed}
          </p>
        )}
      </div>
      {item.variantId && onAdd ? (
        <button
          type="button"
          onClick={add}
          disabled={state === 'adding' || state === 'added'}
          aria-label={`${MAP_COPY.add} ${item.name}`}
          className={`${pillButton} shrink-0 bg-white text-brand-black ring-1 ring-charcoal/20 hover:ring-charcoal/40 disabled:opacity-70`}
        >
          {state === 'adding' ? (
            <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          ) : state === 'added' ? (
            <Check className="size-3.5" aria-hidden="true" />
          ) : (
            <Plus className="size-3.5" aria-hidden="true" />
          )}
          {state === 'adding' ? MAP_COPY.adding : state === 'added' ? MAP_COPY.added : MAP_COPY.add}
        </button>
      ) : !item.variantId && item.href ? (
        <Link
          href={item.href}
          className={`shrink-0 self-center font-subhead text-xs font-semibold text-amber underline-offset-2 hover:underline ${focusRing}`}
        >
          {MAP_COPY.seeWhere}
        </Link>
      ) : null}
    </li>
  )
}

function SheetBody({ store, titleId, onAdd }: { store: PlacedStore; titleId: string; onAdd?: AddItem }) {
  const mine = useMyStores()
  const [saving, setSaving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const saved = store.picked || mine.stores.some((s) => s.id === store.id)
  const directions = directionsUrl(store)
  const meta = storeMeta(store)

  async function save() {
    setSaving(true)
    setSaveFailed(false)
    try {
      await saveMyStores([
        ...mine.stores,
        {
          id: store.id,
          name: store.name,
          banner: null,
          address: store.street,
          city: store.city,
          state: store.state,
          lat: store.lat,
          lng: store.lng,
        },
      ])
    } catch {
      setSaveFailed(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div data-testid="store-sheet" data-store-id={store.id}>
      <div className="flex items-start gap-3 pr-10">
        <Store className="mt-1 size-5 shrink-0 text-brand-black" aria-hidden="true" />
        <div className="min-w-0">
          <h2 id={titleId} className="font-headline text-xl text-brand-black">
            {store.name}
          </h2>
          {meta && <p className="font-body text-xs text-charcoal-soft">{meta}</p>}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {directions && (
          <a
            href={directions}
            target="_blank"
            rel="noopener noreferrer"
            className={`${pillButton} bg-brand-black text-white hover:bg-charcoal`}
          >
            <Navigation className="size-3.5" aria-hidden="true" />
            {MAP_COPY.directions}
          </a>
        )}
        {saved ? (
          <p className="inline-flex min-h-[44px] items-center gap-1.5 px-2 font-subhead text-xs font-semibold text-brand-black">
            <Check className="size-3.5" aria-hidden="true" />
            {MAP_COPY.yourStore}
          </p>
        ) : (
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className={`${pillButton} bg-white text-brand-black ring-1 ring-charcoal/20 hover:ring-charcoal/40 disabled:opacity-60`}
          >
            {saving && <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {saving ? MAP_COPY.saving : MAP_COPY.saveStore}
          </button>
        )}
      </div>
      {saveFailed && (
        <p role="alert" className="mt-1 font-body text-xs text-red-700">
          {MAP_COPY.saveFailed}
        </p>
      )}

      {store.items.length > 0 && (
        <section className="mt-4 border-t border-charcoal/10 pt-3" aria-label={itemsHeading(store.items.length)}>
          <h3 className="font-subhead text-xs font-semibold text-charcoal-soft">{itemsHeading(store.items.length)}</h3>
          <ul className="divide-y divide-charcoal/10">
            {store.items.map((item) => (
              <ItemRow key={item.id} item={item} onAdd={onAdd} />
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

const closeButton =
  'absolute right-2 top-2 inline-flex size-11 items-center justify-center rounded-full text-charcoal-soft hover:bg-[#f5f5f7] hover:text-brand-black focus:outline-none focus-visible:ring-2 focus-visible:ring-amber'

export interface StoreSheetProps {
  store: PlacedStore | null
  /** 1024px and up: a card over the map instead of a bottom sheet. */
  wide: boolean
  /** Where the wide card sits: over the map's lower left, or under the map. */
  placement?: 'over' | 'below'
  onClose: () => void
  /** Focus goes back here when the sheet closes (the store's pin). */
  returnFocus: () => void
  onAdd?: AddItem
}

export function StoreSheet({ store, wide, placement = 'over', onClose, returnFocus, onAdd }: StoreSheetProps) {
  const titleId = useId()
  const cardRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  const storeId = store?.id ?? null

  // The card: focus moves in when a store opens; Escape closes it.
  useEffect(() => {
    if (!wide || !storeId) return
    cardRef.current?.focus()
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      e.preventDefault()
      onClose()
      returnFocus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [wide, storeId, onClose, returnFocus])

  if (wide) {
    if (!store) return null
    return (
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={
          placement === 'over'
            ? 'absolute bottom-3 left-3 z-10 max-h-[calc(100%-1.5rem)] w-[340px] max-w-[calc(100%-1.5rem)] overflow-y-auto rounded-2xl bg-white p-4 shadow-xl ring-1 ring-charcoal/10 focus:outline-none'
            : 'relative mt-3 rounded-2xl bg-white p-4 ring-1 ring-charcoal/10 focus:outline-none'
        }
      >
        <SheetBody store={store} titleId={titleId} onAdd={onAdd} />
        <button
          type="button"
          onClick={() => {
            onClose()
            returnFocus()
          }}
          className={closeButton}
        >
          <X className="size-5" aria-hidden="true" />
          <span className="sr-only">{MAP_COPY.close}</span>
        </button>
      </div>
    )
  }

  return (
    <Dialog.Root open={store !== null} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/60" />
        <Dialog.Content
          ref={sheetRef}
          aria-describedby={undefined}
          // The sheet itself takes focus, not its first button.
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            sheetRef.current?.focus()
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            returnFocus()
          }}
          tabIndex={-1}
          className="fixed inset-x-0 bottom-0 z-[60] mx-auto max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-xl focus:outline-none"
        >
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-charcoal/20" aria-hidden="true" />
          {store && (
            <>
              <Dialog.Title className="sr-only">{store.name}</Dialog.Title>
              <SheetBody store={store} titleId={titleId} onAdd={onAdd} />
            </>
          )}
          <Dialog.Close className={`${closeButton} top-3`}>
            <X className="size-5" aria-hidden="true" />
            <span className="sr-only">{MAP_COPY.close}</span>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
