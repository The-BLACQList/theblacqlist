'use client'

import { useSyncExternalStore } from 'react'

/**
 * Ticket 428 (T05, U03): "Shortcuts: On · Turn Off" on every queue is one
 * setting, kept in this browser. On unless it was turned off (WCAG 2.1.4).
 */
export const SHORTCUTS_KEY = 'blq:admin-shortcuts'
const CHANGED = 'blq:admin-shortcuts-changed'

export function readShortcuts(): boolean {
  try {
    return window.localStorage.getItem(SHORTCUTS_KEY) !== 'off'
  } catch {
    return true
  }
}

export function saveShortcuts(on: boolean): void {
  try {
    window.localStorage.setItem(SHORTCUTS_KEY, on ? 'on' : 'off')
  } catch {
    // Private windows can refuse storage. The keys then stay as they were.
  }
  window.dispatchEvent(new Event(CHANGED))
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(CHANGED, onChange)
    window.removeEventListener('storage', onChange)
  }
}

export function useShortcuts(): boolean {
  return useSyncExternalStore(subscribe, readShortcuts, () => true)
}

export interface KeyPress {
  key: string
  metaKey?: boolean
  ctrlKey?: boolean
  altKey?: boolean
  repeat?: boolean
}

/**
 * The shortcut a key press means, or null: always null with the setting off,
 * with a modifier held, or while typing in a field.
 */
export function shortcutFor(
  e: KeyPress,
  { on, typing, keys }: { on: boolean; typing: boolean; keys: readonly string[] }
): string | null {
  if (!on || typing || e.metaKey || e.ctrlKey || e.altKey) return null
  const key = e.key.toLowerCase()
  if (!keys.includes(key)) return null
  // Holding J runs down the list. Holding A must not approve the next one too.
  if (e.repeat && key !== 'j' && key !== 'k') return null
  return key
}
