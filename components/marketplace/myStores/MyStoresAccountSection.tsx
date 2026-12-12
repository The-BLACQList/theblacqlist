'use client'

// Ticket 214: "My Stores" on /account. Lists the shopper's stores with Remove,
// and a button that opens the sheet to add more.

import { useState } from 'react'

import { openMyStoresSheet, removeMyStore, useMyStores } from '@/lib/marketplace/myStores/client'
import { storeAddressLine } from '@/lib/marketplace/myStores/shared'

import { MyStoresSheet } from './MyStoresSheet'

export function MyStoresAccountSection() {
  const { status, stores } = useMyStores()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function remove(id: string) {
    setBusy(id)
    setError(null)
    try {
      await removeMyStore(id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'We could not remove that store. Try again.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <section aria-labelledby="my-stores-heading" data-testid="account-my-stores">
      <h2 id="my-stores-heading" className="font-headline font-medium text-[22px] text-ink mb-3">
        My Stores
      </h2>
      <p className="font-body text-sm text-charcoal mb-2">
        The stores you shop at. We check them first for Black-owned brands.
      </p>
      {status === 'ready' && stores.length > 0 && (
        <ul>
          {stores.map((s) => (
            <li key={s.id} className="flex min-h-[52px] items-center gap-3 border-t border-hairline py-2">
              <span className="min-w-0 flex-1">
                <span className="block font-subhead text-[15px] font-semibold text-ink">{s.name}</span>
                <span className="block font-body text-xs text-charcoal">{storeAddressLine(s)}</span>
              </span>
              <button
                type="button"
                onClick={() => remove(s.id)}
                disabled={busy !== null}
                aria-label={`Remove ${s.name}`}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-3 font-subhead text-sm font-semibold text-charcoal-soft hover:text-brand-black disabled:opacity-60"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="font-body text-xs text-red-600 mb-2">
          {error}
        </p>
      )}
      <div className="border-t border-hairline pt-3">
        <button
          type="button"
          onClick={(e) => openMyStoresSheet(e.currentTarget)}
          className="inline-flex min-h-[44px] items-center rounded-full border border-charcoal/15 px-5 font-subhead text-sm font-semibold text-brand-black hover:border-amber-gold"
        >
          {stores.length > 0 ? 'Change My Stores' : 'Pick Your Stores'}
        </button>
      </div>
      <MyStoresSheet />
    </section>
  )
}
