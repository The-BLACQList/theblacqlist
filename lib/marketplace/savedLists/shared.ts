// Ticket 219: Saved Lists. What the browser and the server share: the shape
// of a saved list, the input checks, the fixed copy (so the copy-rule test can
// read it) and the hand-offs kept in the browser.
//
// A saved list holds the lines as typed and the item the shopper picked for
// each, ids only (supabase/migrations/20270102000000_shopping_lists.sql).

import { z } from 'zod'

import { WORKING_LIST_MAX_LINE_LENGTH, WORKING_LIST_MAX_LINES } from '@/lib/marketplace/workingList'

export const SAVED_LIST_NAME_MAX = 60
/** Lists one shopper keeps. Checked by the API before a save. */
export const SAVED_LISTS_MAX = 50
/** Requests per shopper per RATE_WINDOW_SECONDS, across the list routes. */
export const SAVED_LISTS_RATE_LIMIT = 120
export const SAVED_LISTS_RATE_WINDOW_SECONDS = 600

export type ChosenKind = 'seller' | 'directory'

export interface SavedListItem {
  text: string
  chosen_kind: ChosenKind | null
  chosen_id: string | null
  /** Seller items: the variant picked on Shop My List, when there was one. */
  chosen_variant_id?: string | null
}

/** The lines' matches and their stores when the list was last shopped. */
export interface ListSnapshot {
  v: 1
  /** "seller:<id>" or "directory:<id>" */
  items: string[]
  stores: string[]
}

export interface SinceCounts {
  newOptions: number
  storesGone: number
  notAvailable: number
}

export interface SavedListLine {
  text: string
  /** A chosen seller item that can't be bought now: shown, never added. */
  notAvailable: boolean
}

export interface SavedListSummary {
  id: string
  name: string
  lines: SavedListLine[]
  items: SavedListItem[]
  repeatDay: number | null
  lastShoppedAt: string | null
  /** null when the catalog could not be read, or before the first shop. */
  since: SinceCounts | null
  /** Lines whose chosen item is a seller item, purchasable or not. */
  sellerLines: number
  /** Remind Me (ticket 364): a reorder email on the repeat day. */
  remind: boolean
  /**
   * Ticket 364: new options since the shopper last opened this page. null
   * with the habits flag off, the catalog unread, or nothing to compare with.
   */
  newSinceSeen: number | null
}

/** A list as the 215 card and the save button see it. */
export interface SavedListBrief {
  id: string
  name: string
  itemCount: number
}

export const itemKey = (kind: ChosenKind, id: string) => `${kind}:${id}`

// ─── Input ───────────────────────────────────────────────────────────────────

const uuid = z.string().uuid()

const itemSchema = z
  .strictObject({
    text: z.string().trim().min(1).max(WORKING_LIST_MAX_LINE_LENGTH),
    chosen_kind: z.enum(['seller', 'directory']).nullable(),
    chosen_id: uuid.nullable(),
    chosen_variant_id: uuid.nullable().optional(),
  })
  .refine((i) => (i.chosen_kind === null) === (i.chosen_id === null), 'chosen_kind and chosen_id go together')
  .refine((i) => !i.chosen_variant_id || i.chosen_kind === 'seller', 'variants are seller items only')

export const listNameSchema = z.string().trim().min(1).max(SAVED_LIST_NAME_MAX)
export const listItemsSchema = z.array(itemSchema).min(1).max(WORKING_LIST_MAX_LINES)
export const repeatDaySchema = z.number().int().min(0).max(6).nullable()

export const createListSchema = z.strictObject({
  name: listNameSchema,
  items: listItemsSchema,
})

export const updateListSchema = z
  .strictObject({
    name: listNameSchema.optional(),
    repeatDay: repeatDaySchema.optional(),
    items: listItemsSchema.optional(),
    /** Ticket 364, habits flag on only. Needs a repeat day. */
    remind: z.boolean().optional(),
    /** The browser's zone, saved with Remind Me so the email comes in their morning. */
    timezone: z.string().max(64).optional(),
  })
  .refine(
    (u) => u.name !== undefined || u.repeatDay !== undefined || u.items !== undefined || u.remind !== undefined,
    'nothing to change'
  )
  .refine((u) => !(u.remind === true && u.repeatDay === null), 'Remind Me needs a repeat day')

/** A stored items value, read defensively: rows that don't fit are dropped. */
export function readItems(value: unknown): SavedListItem[] {
  if (!Array.isArray(value)) return []
  const out: SavedListItem[] = []
  for (const raw of value) {
    const parsed = itemSchema.safeParse(raw)
    if (parsed.success) out.push(parsed.data)
  }
  return out
}

export function readSnapshot(value: unknown): ListSnapshot | null {
  if (!value || typeof value !== 'object') return null
  const v = value as Record<string, unknown>
  const strings = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : null)
  const items = strings(v.items)
  const stores = strings(v.stores)
  if (v.v !== 1 || !items || !stores) return null
  return { v: 1, items, stores }
}

// ─── Copy ────────────────────────────────────────────────────────────────────

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export const SAVE_COPY = {
  save: 'Save This List',
  update: 'Update Saved List',
  saving: 'Saving…',
  nameLabel: 'List Name',
  defaultName: 'My List',
  saveNow: 'Save List',
  cancel: 'Cancel',
  saved: (name: string) => `Saved as ${name}.`,
  updated: (name: string) => `${name} is up to date.`,
  seeLists: 'See Your Lists',
  failed: 'We could not save your list. Try again.',
  full: `You have ${SAVED_LISTS_MAX} saved lists. Delete one to save another.`,
  signInTitle: 'Save This List',
  signInBody: (n: number) =>
    `Sign in to save this list and shop it again next week. Your ${plural(n, 'item stays', 'items stay')} right here while you sign in.`,
  createAccount: 'Create Free Account',
  signIn: 'Sign In',
  notNow: 'Not Now',
} as const

export const LISTS_COPY = {
  title: 'Your Saved Lists',
  intro: 'Lists you saved from Shop My List. Shop one again any week.',
  itemCount: (n: number) => plural(n, 'item', 'items'),
  lastShopped: (date: string) => `Last shopped ${date}`,
  weekly: (day: number) => `Weekly · ${DAY_SHORT[day] ?? ''}`,
  noChanges: 'No changes since you last shopped it.',
  shopAgain: 'Shop This List Again',
  addToCart: 'Add List to Cart',
  adding: 'Adding…',
  added: (n: number) => `Added ${plural(n, 'item', 'items')} to your cart.`,
  skipped: (k: number) => `${plural(k, 'item', 'items')} not available right now, skipped.`,
  noneToAdd: 'None of these items can be added right now.',
  viewCart: 'View Cart',
  notAvailable: 'Not available right now',
  seeItems: 'See Items',
  edit: 'Edit',
  editTitle: 'Edit List',
  repeatLabel: 'Repeat',
  noRepeat: 'No Repeat',
  weeklyOn: (day: number) => `Weekly on ${DAY_NAMES[day] ?? ''}`,
  repeatNote: 'A label to help you plan. We don’t send reminders yet.',
  // Ticket 364, with the habits flag on.
  repeatNoteRemind: 'Pick a day, then turn on Remind Me for an email that morning.',
  remindLabel: 'Remind Me',
  remindHint: (day: number) => `An email on ${DAY_NAMES[day] ?? ''} morning to shop this list again.`,
  reminderOn: 'Reminder On',
  remindEmailFailed: 'Saved. The reminder email didn’t turn on: turn on Reorder Reminders in Notifications.',
  newSinceTitle: 'New Since You Last Looked',
  newSinceItem: (name: string, n: number) => `${name}: ${plural(n, 'new option', 'new options')}`,
  saveChanges: 'Save Changes',
  cancel: 'Cancel',
  delete: 'Delete',
  deleteTitle: (name: string) => `Delete ${name}?`,
  deleteBody: 'This removes the list from your account. The list on your device stays as it is.',
  deleteConfirm: 'Delete List',
  keep: 'Keep List',
  deleted: (name: string) => `Deleted ${name}.`,
  failed: 'Something went wrong. Please try again.',
  emptyTitle: 'No Saved Lists Yet',
  emptyBody: 'Check your list with Shop My List, then tap Save This List to shop it again next week.',
  emptyAction: 'Write Your List',
  listActions: (name: string) => `Actions for ${name}`,
} as const

export const CARD_COPY = {
  heading: 'Your Saved Lists',
  reorder: 'Reorder a Saved List',
  seeLists: 'See Your Lists',
  chatInstead: 'Chat with Cue Instead',
} as const

/** "Since Dec 5, 2026: 2 new options, 1 store no longer listed" */
export function sinceLine(date: string, c: SinceCounts): string {
  const parts: string[] = []
  if (c.newOptions > 0) parts.push(plural(c.newOptions, 'new option', 'new options'))
  if (c.storesGone > 0) parts.push(`${plural(c.storesGone, 'store', 'stores')} no longer listed`)
  if (c.notAvailable > 0) parts.push(`${plural(c.notAvailable, 'item', 'items')} not available right now`)
  return parts.length === 0 ? LISTS_COPY.noChanges : `Since ${date}: ${parts.join(', ')}`
}

// ─── Browser hand-offs ───────────────────────────────────────────────────────

/** A save waiting on sign-in (localStorage: it survives a new tab from the email link). */
export const PENDING_SAVE_KEY = 'bq_saved_list_pending_v1'
/** The saved list being shopped again (sessionStorage: this tab only). */
export const ACTIVE_LIST_KEY = 'bq_saved_list_active_v1'
const PENDING_MAX_AGE_MS = 24 * 60 * 60 * 1000

export const LISTS_PATH = '/account/lists'
export const PENDING_RETURN_PATH = `${LISTS_PATH}?save=pending`

export interface PendingSave {
  name: string
  items: SavedListItem[]
}

export interface ActiveList {
  id: string
  name: string
  items: SavedListItem[]
}

function storage(kind: 'local' | 'session'): Storage | null {
  try {
    return typeof window === 'undefined' ? null : kind === 'local' ? window.localStorage : window.sessionStorage
  } catch {
    return null
  }
}

export function writePendingSave(save: PendingSave, now = Date.now()): void {
  try {
    storage('local')?.setItem(PENDING_SAVE_KEY, JSON.stringify({ v: 1, at: now, ...save }))
  } catch {
    // Storage full or blocked: the shopper saves again after signing in.
  }
}

export function takePendingSave(now = Date.now()): PendingSave | null {
  const store = storage('local')
  if (!store) return null
  let raw: string | null = null
  try {
    raw = store.getItem(PENDING_SAVE_KEY)
    store.removeItem(PENDING_SAVE_KEY)
  } catch {
    return null
  }
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as { v?: unknown; at?: unknown; name?: unknown; items?: unknown }
    if (v.v !== 1 || typeof v.at !== 'number' || now - v.at > PENDING_MAX_AGE_MS) return null
    const name = listNameSchema.safeParse(v.name)
    const items = listItemsSchema.safeParse(v.items)
    if (!name.success || !items.success) return null
    return { name: name.data, items: items.data }
  } catch {
    return null
  }
}

/**
 * Shop sweep. takePendingSave only runs on /account/lists, so a save the
 * shopper never signed in for stayed on the device. Shop My List calls this
 * on load: a save older than a day, with no time on it, or unreadable is
 * removed. A fresh one is left for sign-in.
 */
export function dropStalePendingSave(now = Date.now()): void {
  const store = storage('local')
  if (!store) return
  try {
    const raw = store.getItem(PENDING_SAVE_KEY)
    if (!raw) return
    let at: unknown
    try {
      at = (JSON.parse(raw) as { at?: unknown } | null)?.at
    } catch {
      at = undefined
    }
    if (typeof at !== 'number' || now - at > PENDING_MAX_AGE_MS) store.removeItem(PENDING_SAVE_KEY)
  } catch {
    // Storage blocked: nothing to clear.
  }
}

export function writeActiveList(list: ActiveList): void {
  try {
    storage('session')?.setItem(ACTIVE_LIST_KEY, JSON.stringify(list))
  } catch {
    // Without it the page offers Save This List instead of Update.
  }
}

export function readActiveList(): ActiveList | null {
  try {
    const raw = storage('session')?.getItem(ACTIVE_LIST_KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as { id?: unknown; name?: unknown; items?: unknown }
    if (typeof v.id !== 'string' || typeof v.name !== 'string') return null
    const items = readItems(v.items)
    return items.length > 0 ? { id: v.id, name: v.name, items } : null
  } catch {
    return null
  }
}

export function clearActiveList(): void {
  try {
    storage('session')?.removeItem(ACTIVE_LIST_KEY)
  } catch {
    // Nothing to clear.
  }
}

/** The saved list applies while the working list is still its lines, in order. */
export function activeFor(active: ActiveList | null, lines: readonly string[]): ActiveList | null {
  if (!active || active.items.length !== lines.length) return null
  return active.items.every((item, i) => item.text === lines[i]) ? active : null
}
