// Ticket 215: the shopper's working list. One list of up to 30 lines, kept on
// this device in localStorage, signed in or not. The Shop home's list card
// writes it, "Add to my list" on a product page (217) adds to it, and list
// matching (218) reads it. Saved lists (219) are a separate, account-side thing.
//
// Nothing here leaves the browser. Every storage call is wrapped: private
// windows and full storage throw, and the list then lives for this page only.

import { useSyncExternalStore } from 'react'

export const WORKING_LIST_KEY = 'bq_working_list_v1'
export const WORKING_LIST_MAX_LINES = 30
export const WORKING_LIST_MAX_LINE_LENGTH = 120

/**
 * List matching (218) isn't built yet. Until it merges, the Shop My List
 * button and the Try chips stay hidden even with FEATURE_AI_ASSISTANT on, and
 * the card shows the working list only. 218 flips this.
 */
export const LIST_MATCHING_READY = false

/** The Try chips: each one prefills the list box. */
export const QUICK_STARTS: ReadonlyArray<{ label: string; lines: readonly string[] }> = [
  {
    label: 'Cookout for 12',
    lines: ['burger patties', 'hot dogs', 'buns', 'bbq sauce', 'seasoning', 'potato salad', 'lemonade', 'charcoal'],
  },
  {
    label: "This Week's Groceries",
    lines: ['eggs', 'milk', 'bread', 'chicken', 'rice', 'greens', 'hot sauce', 'coffee'],
  },
  {
    label: 'Wash Day',
    lines: ['shampoo', 'deep conditioner', 'leave-in conditioner', 'hair oil', 'edge control', 'satin bonnet'],
  },
]

type Stored = { v: 1; lines: string[] }

const BULLET = /^(?:[-*•·]|\d{1,2}[.)]|\[\s?[xX]?\s?\])\s*/

/** One typed line, tidied: bullets and checkboxes off, spaces squeezed, capped. */
export function cleanLine(raw: string): string {
  return raw
    .trim()
    .replace(BULLET, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, WORKING_LIST_MAX_LINE_LENGTH)
    .trim()
}

/**
 * Typed or pasted text into list lines. New lines, commas and semicolons all
 * split, so "eggs, hot sauce" and a pasted column both work. Blank lines and
 * repeats (ignoring case) drop out, and the list keeps its first 30 lines.
 */
export function parseListText(text: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const part of text.split(/[\n\r,;]+/)) {
    const line = cleanLine(part)
    const key = line.toLowerCase()
    if (!line || seen.has(key)) continue
    seen.add(key)
    out.push(line)
    if (out.length === WORKING_LIST_MAX_LINES) break
  }
  return out
}

/** How many lines the text would make before the cap, to say when some are left off. */
export function countListLines(text: string): number {
  const seen = new Set<string>()
  for (const part of text.split(/[\n\r,;]+/)) {
    const line = cleanLine(part).toLowerCase()
    if (line) seen.add(line)
  }
  return seen.size
}

// ─── Storage ─────────────────────────────────────────────────────────────────

const EMPTY: readonly string[] = Object.freeze([])
let cache: readonly string[] | null = null
const listeners = new Set<() => void>()

function readStorage(): readonly string[] {
  try {
    const raw = window.localStorage.getItem(WORKING_LIST_KEY)
    if (!raw) return EMPTY
    const parsed = JSON.parse(raw) as Partial<Stored>
    if (!Array.isArray(parsed.lines)) return EMPTY
    return parseListText(parsed.lines.filter((l): l is string => typeof l === 'string').join('\n'))
  } catch {
    return EMPTY
  }
}

function emit(): void {
  for (const l of listeners) l()
}

/** The list as it is now. Empty on the server. */
export function readWorkingList(): readonly string[] {
  if (typeof window === 'undefined') return EMPTY
  cache ??= readStorage()
  return cache
}

/** Replaces the list. Returns the lines kept (tidied, at most 30). */
export function writeWorkingList(lines: readonly string[]): readonly string[] {
  const next = parseListText(lines.join('\n'))
  cache = next.length ? next : EMPTY
  try {
    if (next.length) window.localStorage.setItem(WORKING_LIST_KEY, JSON.stringify({ v: 1, lines: next } satisfies Stored))
    else window.localStorage.removeItem(WORKING_LIST_KEY)
  } catch {
    // Kept in memory for this page.
  }
  emit()
  return cache
}

export type AddResult = 'added' | 'already' | 'full' | 'empty'

/** "Add to my list" (217): one item on the end, unless it's there or the list is full. */
export function addToWorkingList(item: string): AddResult {
  const line = cleanLine(item)
  if (!line) return 'empty'
  const now = readWorkingList()
  if (now.some((l) => l.toLowerCase() === line.toLowerCase())) return 'already'
  if (now.length >= WORKING_LIST_MAX_LINES) return 'full'
  writeWorkingList([...now, line])
  return 'added'
}

export function removeFromWorkingList(item: string): void {
  const key = item.toLowerCase()
  writeWorkingList(readWorkingList().filter((l) => l.toLowerCase() !== key))
}

export function clearWorkingList(): void {
  writeWorkingList([])
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  // Another tab changed it.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== WORKING_LIST_KEY && e.key !== null) return
    cache = readStorage()
    l()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(l)
    window.removeEventListener('storage', onStorage)
  }
}

/** The working list in React. Empty on the server and on the first paint. */
export function useWorkingList(): readonly string[] {
  return useSyncExternalStore(subscribe, readWorkingList, () => EMPTY)
}

/** Tests only. */
export function resetWorkingListForTests(): void {
  cache = null
  listeners.clear()
}
