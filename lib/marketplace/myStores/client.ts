// Ticket 214: My Stores in the browser. One small store per page that the
// chip, the sheet, /account and (later) 217/218 read with useMyStores().
//
//   * Signed in, the picks come from /api/marketplace/my-stores. If this device
//     still holds signed-out picks (the shopper just signed in), they are
//     merged into the account once and the device copy is cleared.
//   * Signed out, the picks are store ids in localStorage; names come from
//     /api/marketplace/stores/lookup.
//
// The sheet's open state lives here too, so anything can open it:
// openMyStoresSheet() from the chip or /account, askForMyStores() before the
// first list results (it opens once, unless the shopper has picks or tapped
// Not Now on this device).

import { useEffect, useSyncExternalStore } from 'react'

import { clearLocalIds, readLocalIds, readNotNow, writeLocalIds, writeNotNow } from './local'
import type { MyStore } from './shared'

export interface MyStoresState {
  status: 'idle' | 'loading' | 'ready'
  signedIn: boolean
  stores: MyStore[]
  sheetOpen: boolean
}

const INITIAL: MyStoresState = { status: 'idle', signedIn: false, stores: [], sheetOpen: false }

let state: MyStoresState = INITIAL
const listeners = new Set<() => void>()
let loading: Promise<void> | null = null
/** Where focus goes when the sheet closes. */
let returnFocusTo: HTMLElement | null = null

function set(patch: Partial<MyStoresState>): void {
  state = { ...state, ...patch }
  for (const l of listeners) l()
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

type Json<T> = { data?: T; error?: string }

async function call<T>(method: 'GET' | 'POST' | 'PUT', url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
  })
  const json = (await res.json().catch(() => ({}))) as Json<T>
  if (!res.ok || json.data === undefined) throw new Error(json.error ?? 'Something went wrong. Try again.')
  return json.data
}

async function load(): Promise<void> {
  set({ status: 'loading' })
  try {
    const me = await call<{ signedIn: boolean; stores: MyStore[] }>('GET', '/api/marketplace/my-stores')
    if (me.signedIn) {
      const local = readLocalIds()
      if (local.length === 0) return set({ status: 'ready', signedIn: true, stores: me.stores })
      const merged = await call<{ stores: MyStore[] }>('POST', '/api/marketplace/my-stores/merge', { ids: local })
      clearLocalIds()
      return set({ status: 'ready', signedIn: true, stores: merged.stores })
    }
    const ids = readLocalIds()
    const found = ids.length
      ? (await call<{ stores: MyStore[] }>('POST', '/api/marketplace/stores/lookup', { ids })).stores
      : []
    // A store that closed since it was picked drops off the device too.
    if (found.length !== ids.length) writeLocalIds(found.map((s) => s.id))
    set({ status: 'ready', signedIn: false, stores: found })
  } catch {
    // Kept as it was; the next page tries again.
    loading = null
    set({ status: 'ready' })
  }
}

/** Loads the picks once per page. */
export function ensureMyStoresLoaded(): Promise<void> {
  loading ??= load()
  return loading
}

/** Saves the shopper's stores as exactly `stores`. Throws with a message on failure. */
export async function saveMyStores(stores: MyStore[]): Promise<void> {
  const ids = stores.map((s) => s.id)
  if (state.signedIn) {
    const saved = await call<{ stores: MyStore[] }>('PUT', '/api/marketplace/my-stores', { ids })
    set({ stores: saved.stores })
    return
  }
  writeLocalIds(ids)
  set({ stores: stores.map(({ distanceMi: _d, ...s }) => s) })
}

export async function removeMyStore(id: string): Promise<void> {
  await saveMyStores(state.stores.filter((s) => s.id !== id))
}

export function openMyStoresSheet(opener?: HTMLElement | null): void {
  returnFocusTo = opener ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
  set({ sheetOpen: true })
}

/** Closes the sheet. `notNow` remembers, on this device, not to offer it again. */
export function closeMyStoresSheet(notNow = false): void {
  if (notNow) writeNotNow()
  set({ sheetOpen: false })
}

/** The element focus returns to, or the chip when the sheet opened by itself. */
export function takeReturnFocus(): HTMLElement | null {
  const el = returnFocusTo?.isConnected ? returnFocusTo : document.querySelector<HTMLElement>('[data-my-stores-chip]')
  returnFocusTo = null
  return el
}

/**
 * Before the first list results (218): opens the sheet once, when the
 * shopper has no stores and hasn't tapped Not Now on this device.
 */
export async function askForMyStores(): Promise<void> {
  if (readNotNow()) return
  await ensureMyStoresLoaded()
  if (state.stores.length === 0 && !state.sheetOpen && !readNotNow()) {
    returnFocusTo = document.querySelector<HTMLElement>('[data-my-stores-chip]')
    set({ sheetOpen: true })
  }
}

/** The picks, loaded on first use. */
export function useMyStores(): MyStoresState {
  const snap = useSyncExternalStore(subscribe, myStoresSnapshot, () => INITIAL)
  useEffect(() => {
    void ensureMyStoresLoaded()
  }, [])
  return snap
}

/** The current state, outside React (tests, 217/218 checks). */
export function myStoresSnapshot(): MyStoresState {
  return state
}

/** Tests only. */
export function resetMyStoresForTests(): void {
  state = INITIAL
  loading = null
  returnFocusTo = null
  listeners.clear()
}
