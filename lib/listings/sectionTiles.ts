import type { DayHours, WeeklyHours } from '@/types'
import type { ChecklistItem } from '@/lib/ai/checklist'
import { FINISH_ITEMS } from '@/lib/listings/finishItems'
import { formatTime } from '@/lib/listings/openStatus'
import type { HeldKind } from '@/lib/import/held'
import { EDIT_TABS, TAB_SECTIONS, isEditTab, tabForAnchor, type EditTab, type EditTabId } from './editTabs'

// =============================================================================
// Ticket 395: Editor Section Tiles (founder pick B, 2026-12-18).
// =============================================================================
// The edit page shows one tile per section (the same groups as the tabs in
// editTabs.ts), each with what's left to fill and a peek at what's there.
// Tapping a tile shows only that section's cards. Pure and client-safe.
// =============================================================================

/** "✓ Done", "2 to Fill", or nothing when the section has no checklist items. */
export type TileStatus = { kind: 'done' } | { kind: 'todo'; missing: number } | null

/** The section a checklist item is filled in. */
export function sectionForItem(itemId: string): EditTabId | null {
  return tabForAnchor(FINISH_ITEMS[itemId]?.anchor)
}

export function tileStatus(id: EditTabId, items: readonly ChecklistItem[]): TileStatus {
  const mine = items.filter((i) => sectionForItem(i.id) === id)
  if (mine.length === 0) return null
  const missing = mine.filter((i) => !i.passed).length
  return missing === 0 ? { kind: 'done' } : { kind: 'todo', missing }
}

export function statusText(status: TileStatus): string | null {
  if (!status) return null
  return status.kind === 'done' ? '✓ Done' : `${status.missing} to Fill`
}

/**
 * Next Up: the first missing item, by section in tile order and then by card
 * in the section's order. Null when nothing is missing, or when it sits in a
 * section the page doesn't show.
 */
export function nextUp(
  items: readonly ChecklistItem[],
  tabs: readonly EditTab[] = EDIT_TABS
): { item: ChecklistItem; section: EditTabId } | null {
  const shown = new Set(tabs.map((t) => t.id))
  let best: { item: ChecklistItem; section: EditTabId; rank: number } | null = null
  for (const item of items) {
    if (item.passed) continue
    const section = sectionForItem(item.id)
    if (!section || !shown.has(section)) continue
    const card = (FINISH_ITEMS[item.id]?.anchor ?? '').slice(1)
    const rank = EDIT_TABS.findIndex((t) => t.id === section) * 100 + TAB_SECTIONS[section].indexOf(card)
    if (!best || rank < best.rank) best = { item, section, rank }
  }
  return best ? { item: best.item, section: best.section } : null
}

/**
 * The section to open on load: a card in the address (`#hours`) wins, then
 * `?section=`, then the old `?tab=`. Null shows the tiles.
 */
export function initialSection(
  sectionParam: unknown,
  tabParam?: unknown,
  hash?: string | null
): EditTabId | null {
  const first = (v: unknown): unknown => (Array.isArray(v) ? v[0] : v)
  const fromHash = tabForAnchor(hash)
  if (fromHash) return fromHash
  const section = first(sectionParam)
  if (isEditTab(section)) return section
  const tab = first(tabParam)
  return isEditTab(tab) ? tab : null
}

/** The section after this one among those shown, for "Next: {label}". */
export function nextSection(id: EditTabId, tabs: readonly EditTab[]): EditTab | null {
  const i = tabs.findIndex((t) => t.id === id)
  return i >= 0 ? (tabs[i + 1] ?? null) : null
}

// --- Peeks -------------------------------------------------------------------

export interface PeekInput {
  name: string
  tagline: string | null
  phone: string | null
  mainButton: string | null
  hours: WeeklyHours | null
  /** Approved photo URLs the page shows, in order. */
  photoUrls: readonly string[]
  photoCount: number
  serviceCount: number
  address: string | null
  city: string | null
  socialCount: number
  linkCount: number
  faqCount: number
}

export interface TilePeek {
  lines: string[]
  thumbs: string[]
}

const DAY_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const

/** "Today 9:00 AM–5:00 PM", "Closed Today", or null without hours. */
export function todayHours(hours: WeeklyHours | null, now: Date = new Date()): string | null {
  const day: DayHours | undefined = hours?.[DAY_KEYS[now.getDay()] as keyof WeeklyHours]
  if (!day) return null
  if (day.closed) return 'Closed Today'
  return `Today ${formatTime(day.open)}–${formatTime(day.close)}`
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const clean = (v: string | null | undefined) => (v ?? '').trim()

/** What a tile shows of its section. Empty when nothing there is set. */
export function tilePeek(id: EditTabId, p: PeekInput, now: Date = new Date()): TilePeek {
  const lines: (string | null)[] = []
  let thumbs: string[] = []
  switch (id) {
    case 'basics':
      lines.push(clean(p.name) || null, clean(p.tagline) || null)
      break
    case 'contact':
      lines.push(clean(p.phone) || null, clean(p.mainButton) || null, todayHours(p.hours, now))
      break
    case 'media':
      thumbs = p.photoUrls.slice(0, 3)
      lines.push(p.photoCount > 0 ? count(p.photoCount, 'Photo', 'Photos') : null)
      break
    case 'services':
      lines.push(p.serviceCount > 0 ? count(p.serviceCount, 'Service', 'Services') : null)
      break
    case 'where':
      lines.push(clean(p.address) || clean(p.city) || null)
      break
    case 'social': {
      const n = p.socialCount + p.linkCount
      lines.push(n > 0 ? count(n, 'Link', 'Links') : null)
      break
    }
    case 'more':
      lines.push(p.faqCount > 0 ? count(p.faqCount, 'Question', 'Questions') : null)
      break
  }
  return { lines: lines.filter((l): l is string => l !== null), thumbs }
}

// --- Comes with {plan} ---------------------------------------------------------

/** Where 399's kept finds live. */
const HELD_SECTION: Record<HeldKind, EditTabId> = {
  photo: 'media',
  social: 'social',
  faq: 'more',
  about_full: 'basics',
}

/**
 * The sections whose tile adds "Comes with {plan}": a plan limit stops
 * something there, or a kept find waits there, and that plan is for sale.
 */
export function comesWith(input: {
  socialsLocked: boolean
  /** The plan that unlocks social links (Starter), or null. */
  socialsPlan: string | null
  photosFull: boolean
  faqsFull: boolean
  /** The next plan up for photos and questions, or null. */
  morePlan: string | null
  /** Kinds of kept finds still waiting for an upgrade. */
  heldWaiting: readonly HeldKind[]
}): Partial<Record<EditTabId, string>> {
  const out: Partial<Record<EditTabId, string>> = {}
  if (input.socialsLocked && input.socialsPlan) out.social = input.socialsPlan
  if (input.morePlan) {
    if (input.photosFull) out.media = input.morePlan
    if (input.faqsFull) out.more = input.morePlan
    for (const kind of input.heldWaiting) {
      const section = HELD_SECTION[kind]
      out[section] ??= kind === 'social' ? (input.socialsPlan ?? input.morePlan) : input.morePlan
    }
  }
  return out
}
