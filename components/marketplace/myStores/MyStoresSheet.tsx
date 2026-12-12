'use client'

// Ticket 214: the My Stores sheet (S4 B). The shopper types a ZIP, sees the
// stores near it, ticks the ones they shop at, and saves. The ZIP lives in this
// component's state while the sheet is open and goes nowhere but the lookup.
// Radix Dialog traps focus and closes on Escape; focus goes back to the chip
// (or whatever opened it).

import { useRef, useState, type FormEvent } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Loader2, X } from 'lucide-react'

import {
  closeMyStoresSheet,
  saveMyStores,
  takeReturnFocus,
  useMyStores,
} from '@/lib/marketplace/myStores/client'
import { distanceLabel, saveLabel, storeAddressLine, type MyStore } from '@/lib/marketplace/myStores/shared'

type Near =
  | { state: 'idle' }
  | { state: 'loading'; zip: string }
  | { state: 'done'; zip: string; known: boolean; stores: MyStore[] }
  | { state: 'error'; message: string }

function StoreRow({ store, checked, onToggle }: { store: MyStore; checked: boolean; onToggle: () => void }) {
  const id = `my-store-${store.id}`
  return (
    <li>
      <label
        htmlFor={id}
        className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-[#f5f5f7]"
      >
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={onToggle}
          className="size-5 shrink-0 accent-amber-gold"
        />
        <span className="min-w-0 flex-1">
          <span className="block font-subhead text-sm font-semibold text-brand-black">{store.name}</span>
          <span className="block font-body text-xs text-charcoal-soft">
            {storeAddressLine(store)}
            {store.distanceMi !== undefined ? ` · ${distanceLabel(store.distanceMi)}` : ''}
          </span>
        </span>
      </label>
    </li>
  )
}

function SheetBody() {
  const { stores: saved } = useMyStores()
  const zipRef = useRef<HTMLInputElement>(null)
  const [zip, setZip] = useState('')
  const [near, setNear] = useState<Near>({ state: 'idle' })
  const [picked, setPicked] = useState<Map<string, MyStore>>(() => new Map(saved.map((s) => [s.id, s])))
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const toggle = (store: MyStore) =>
    setPicked((prev) => {
      const next = new Map(prev)
      if (next.has(store.id)) next.delete(store.id)
      else next.set(store.id, store)
      return next
    })

  async function find(e: FormEvent) {
    e.preventDefault()
    const typed = zip.trim()
    if (!/^\d{5}(-\d{4})?$/.test(typed)) {
      setNear({ state: 'error', message: 'Enter a 5-digit ZIP code.' })
      zipRef.current?.focus()
      return
    }
    const five = typed.slice(0, 5)
    setNear({ state: 'loading', zip: five })
    try {
      const res = await fetch('/api/marketplace/stores/near', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ zip: five }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        data?: { known: boolean; stores: MyStore[] }
        error?: string
      }
      if (!res.ok || !json.data) throw new Error(json.error ?? 'We could not look up stores right now. Try again.')
      setNear({ state: 'done', zip: five, known: json.data.known, stores: json.data.stores })
    } catch (err) {
      setNear({ state: 'error', message: err instanceof Error ? err.message : 'Try again.' })
    }
  }

  async function save() {
    setSaving(true)
    setSaveError(null)
    try {
      await saveMyStores([...picked.values()])
      closeMyStoresSheet()
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'We could not save your stores. Try again.')
      setSaving(false)
    }
  }

  const nearIds = new Set(near.state === 'done' ? near.stores.map((s) => s.id) : [])
  // Stores already picked that aren't in this ZIP's list, so they can be unticked too.
  const elsewhere = [...new Map([...saved.map((s) => [s.id, s] as const), ...picked]).values()].filter(
    (s) => !nearIds.has(s.id)
  )

  return (
    <>
      <div className="pr-10">
        <Dialog.Title className="font-headline text-2xl text-brand-black">Pick Your Stores</Dialog.Title>
        <Dialog.Description className="mt-1 font-body text-sm text-charcoal-soft">
          Choose the stores you already shop at. We&apos;ll check them first for Black-owned brands.
        </Dialog.Description>
      </div>

      <form onSubmit={find} className="mt-5 flex items-end gap-2" noValidate>
        <div className="min-w-0 flex-1 space-y-1">
          <label htmlFor="my-stores-zip" className="block font-subhead text-xs font-semibold text-brand-black">
            ZIP Code
          </label>
          <input
            ref={zipRef}
            id="my-stores-zip"
            name="zip"
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={10}
            value={zip}
            onChange={(e) => setZip(e.target.value)}
            aria-invalid={near.state === 'error' ? true : undefined}
            aria-describedby={near.state === 'error' ? 'my-stores-zip-error' : undefined}
            className="h-11 w-full rounded-lg border border-charcoal/20 bg-white px-3 font-body text-base text-brand-black focus:outline-none focus:ring-2 focus:ring-amber-gold/60"
          />
        </div>
        <button
          type="submit"
          disabled={near.state === 'loading'}
          className="inline-flex h-11 min-w-[44px] items-center gap-1.5 rounded-lg bg-brand-black px-4 font-subhead text-sm font-semibold text-white hover:bg-charcoal disabled:opacity-60"
        >
          {near.state === 'loading' && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          Find Stores
        </button>
      </form>
      {near.state === 'error' && (
        <p id="my-stores-zip-error" role="alert" className="mt-2 font-body text-xs text-red-600">
          {near.message}
        </p>
      )}

      <div aria-live="polite">
        {near.state === 'done' && (
          <section className="mt-5" aria-labelledby="my-stores-near-heading">
            <h3 id="my-stores-near-heading" className="font-subhead text-sm font-semibold text-brand-black">
              Stores Near {near.zip}
            </h3>
            {!near.known ? (
              <p className="mt-2 font-body text-sm text-charcoal-soft">
                We don&apos;t have that ZIP code. Check it and try again.
              </p>
            ) : near.stores.length === 0 ? (
              <p className="mt-2 font-body text-sm text-charcoal-soft">
                No stores near {near.zip} yet. We add more as brands tell us where they sell.
              </p>
            ) : (
              <ul className="mt-1 space-y-0.5" data-testid="my-stores-near">
                {near.stores.map((s) => (
                  <StoreRow key={s.id} store={s} checked={picked.has(s.id)} onToggle={() => toggle(s)} />
                ))}
              </ul>
            )}
          </section>
        )}
      </div>

      {elsewhere.length > 0 && (
        <section className="mt-5" aria-labelledby="my-stores-saved-heading">
          <h3 id="my-stores-saved-heading" className="font-subhead text-sm font-semibold text-brand-black">
            Your Stores
          </h3>
          <ul className="mt-1 space-y-0.5">
            {elsewhere.map((s) => (
              <StoreRow key={s.id} store={s} checked={picked.has(s.id)} onToggle={() => toggle(s)} />
            ))}
          </ul>
        </section>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-amber-gold px-6 font-subhead text-sm font-bold text-brand-black hover:bg-light-gold disabled:opacity-60"
        >
          {saving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {saveLabel(picked.size)}
        </button>
        <button
          type="button"
          onClick={() => closeMyStoresSheet(true)}
          className="inline-flex min-h-[44px] items-center px-3 font-subhead text-sm font-semibold text-charcoal-soft hover:text-brand-black"
        >
          Not Now
        </button>
        {saveError && (
          <p role="alert" className="w-full font-body text-xs text-red-600">
            {saveError}
          </p>
        )}
      </div>
    </>
  )
}

/**
 * Mounted once on Shop pages (the marketplace layout) and on /account. Opens
 * when anything calls openMyStoresSheet() or askForMyStores().
 */
export function MyStoresSheet() {
  const { sheetOpen } = useMyStores()
  return (
    <Dialog.Root
      open={sheetOpen}
      onOpenChange={(open) => {
        // Escape, the close button or a tap outside: treated as Not Now.
        if (!open) closeMyStoresSheet(true)
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/60" />
        <Dialog.Content
          data-testid="my-stores-sheet"
          onCloseAutoFocus={(e) => {
            const el = takeReturnFocus()
            if (el) {
              e.preventDefault()
              el.focus()
            }
          }}
          className="fixed inset-x-0 bottom-0 z-[60] mx-auto max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-6"
        >
          <SheetBody />
          <Dialog.Close
            aria-label="Close"
            className="absolute right-3 top-3 inline-flex size-11 items-center justify-center rounded-full text-charcoal-soft hover:bg-[#f5f5f7] hover:text-brand-black focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold"
          >
            <X className="size-5" aria-hidden="true" />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
