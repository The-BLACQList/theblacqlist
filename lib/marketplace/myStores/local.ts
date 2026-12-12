// Ticket 214. The signed-out picks, in localStorage: store ids only, never the
// ZIP. Every read and write sits in try/catch (private mode, full storage, or
// storage turned off just means the picks last for this page).

import { LOCAL_STORES_KEY, NOT_NOW_KEY, cleanIds } from './shared'

export function readLocalIds(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = JSON.parse(window.localStorage.getItem(LOCAL_STORES_KEY) ?? 'null') as { ids?: unknown } | null
    return cleanIds(raw?.ids)
  } catch {
    return []
  }
}

export function writeLocalIds(ids: string[]): void {
  if (typeof window === 'undefined') return
  const kept = cleanIds(ids)
  try {
    if (kept.length === 0) window.localStorage.removeItem(LOCAL_STORES_KEY)
    else window.localStorage.setItem(LOCAL_STORES_KEY, JSON.stringify({ ids: kept }))
  } catch {
    // Kept for this page only.
  }
}

export function clearLocalIds(): void {
  writeLocalIds([])
}

export function readNotNow(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(NOT_NOW_KEY) === '1'
  } catch {
    return false
  }
}

export function writeNotNow(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(NOT_NOW_KEY, '1')
  } catch {
    // Asked again next visit; nothing worse.
  }
}
