'use client'

// Track 3d: which Shop items the shopper has saved, read once per page load
// and shared by every bookmark on the page. Shop pages are cached for
// everyone, so the saved state comes from the browser, never the server
// render. A signed-out tap is kept for a day and saved after sign-in.

import { useEffect, useSyncExternalStore } from 'react'

import { PENDING_SAVE_KEY, readPending, saveKey, writePending, type SaveTarget } from '@/lib/marketplace/productSaves'

interface State {
  loaded: boolean
  signedIn: boolean
  keys: ReadonlySet<string>
}

const EMPTY: State = { loaded: false, signedIn: false, keys: new Set() }
let state: State = EMPTY
let loading: Promise<State> | null = null
const listeners = new Set<() => void>()

function set(next: State) {
  state = next
  for (const l of listeners) l()
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

async function post(t: SaveTarget): Promise<number> {
  const res = await fetch('/api/product-saves', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(t),
  })
  return res.status
}

/** Saves a tap made while signed out, once the shopper is signed in. */
async function finishPending(s: State) {
  if (!s.signedIn) return
  let pending: SaveTarget | null = null
  try {
    pending = readPending(localStorage.getItem(PENDING_SAVE_KEY), Date.now())
    localStorage.removeItem(PENDING_SAVE_KEY)
  } catch {
    return
  }
  if (!pending || s.keys.has(saveKey(pending))) return
  if ((await post(pending).catch(() => 0)) === 201) set({ ...state, keys: new Set([...state.keys, saveKey(pending)]) })
}

export function loadSavedItems(): Promise<State> {
  if (!loading) {
    loading = fetch('/api/product-saves', { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<{ signedIn: boolean; keys: string[] }>) : { signedIn: false, keys: [] }))
      .then((d) => {
        const next = { loaded: true, signedIn: d.signedIn, keys: new Set(d.keys) }
        set(next)
        void finishPending(next)
        return next
      })
      .catch(() => {
        const next = { loaded: true, signedIn: false, keys: new Set<string>() }
        set(next)
        return next
      })
  }
  return loading
}

export function rememberPending(t: SaveTarget) {
  try {
    localStorage.setItem(PENDING_SAVE_KEY, writePending(t, Date.now()))
  } catch {
    // Private mode: the shopper taps again after signing in.
  }
}

/** Optimistic save or remove. Resolves to the HTTP status, 0 on a network error. */
export async function toggleSaved(t: SaveTarget, save: boolean): Promise<number> {
  const key = saveKey(t)
  const flip = (on: boolean) => {
    const keys = new Set(state.keys)
    if (on) keys.add(key)
    else keys.delete(key)
    set({ ...state, keys })
  }
  flip(save)
  try {
    const status = save
      ? await post(t)
      : (await fetch(`/api/product-saves?kind=${t.kind}&id=${t.id}`, { method: 'DELETE' })).status
    const ok = save ? status === 201 : status === 204
    if (!ok) flip(!save)
    return status
  } catch {
    flip(!save)
    return 0
  }
}

export function useSavedItems(): State {
  const s = useSyncExternalStore(subscribe, () => state, () => EMPTY)
  useEffect(() => {
    void loadSavedItems()
  }, [])
  return s
}
