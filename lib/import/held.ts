import type { UpgradeTarget } from '@/lib/stripe/planChecks'
import { SOCIAL_FIELDS, type ImportRow } from './ownerImport'

// =============================================================================
// Ticket 399: Kept for After Upgrade
// =============================================================================
// Pure and client-safe. What the website import found that the page's plan
// can't show yet is kept (table import_held) instead of thrown away:
//
//   social      the social links on a plan without them (Free)
//   faq         questions past the plan's room
//   photo       photos past the plan's room, when the owner filled it
//   about_full  the site's whole About when the plan's limit cut it
//
// Only kept when an upgrade can be bought that shows them (`upgradeTo`). Videos
// and extra buttons are never locked by the import, so nothing of theirs is
// kept. After an upgrade, "Add What We Kept" adds what the new plan has room
// for; the rest keeps waiting.
// =============================================================================

export type HeldKind = 'photo' | 'social' | 'faq' | 'about_full'

export const HELD_KINDS: readonly HeldKind[] = ['photo', 'social', 'faq', 'about_full']

/** One thing to keep. `key` makes a second import update rather than copy. */
export interface HeldItem {
  kind: HeldKind
  key: string
  payload: Record<string, string>
}

/** A kept row as read back. */
export interface HeldRow extends HeldItem {
  id: string
  foundAt: string
}

/** Most photos kept for one page, so a huge site can't fill the table. */
export const MAX_HELD_PHOTOS = 24
/** Most items in one save (photos plus the rest). */
export const MAX_HELD_ITEMS = 60
export const HELD_TEXT_MAX = 8000
export const HELD_KEY_MAX = 2048
/** The questions action's own limits (addListingFaqAction). */
const QUESTION_MAX = 300
const ANSWER_MAX = 2000

const norm = (v: string | null | undefined): string => (v ?? '').trim().toLowerCase().replace(/\s+/g, ' ')

export interface HeldPhotos {
  /** The photos offered, in the sheet's order. */
  choices: readonly { url: string; alt: string | null }[]
  /** The ones the owner picked to bring in now. */
  picked: readonly string[]
  /** Photos the plan has room for now. */
  room: number
  /** The plan's photo cap now, and the cap after `upgradeTo` (null: no cap). */
  limit: number | null
  nextLimit: number | null
}

/**
 * What to keep from one review. `rows` are the rows the sheet shows; `ticked`
 * is what the owner ticked. Nothing is kept without an upgrade to offer.
 */
export function heldFromReview(input: {
  rows: readonly ImportRow[]
  ticked: ReadonlySet<string>
  photos: HeldPhotos | null
  upgradeTo: UpgradeTarget
}): HeldItem[] {
  const { rows, ticked, photos, upgradeTo } = input
  if (upgradeTo === null) return []
  const items: HeldItem[] = []

  for (const r of rows) {
    if (r.locked === null) continue
    if (r.key.startsWith('social:')) {
      const network = r.key.slice('social:'.length)
      const url = r.pairs[0]?.[1]
      if (network in SOCIAL_FIELDS && url && /^https:\/\//i.test(url) && url.length <= HELD_KEY_MAX) {
        items.push({ kind: 'social', key: network, payload: { network, url } })
      }
    } else if (r.kind === 'faq') {
      const question = r.pairs.find(([k]) => k === 'question')?.[1]?.trim()
      const answer = r.pairs.find(([k]) => k === 'answer')?.[1]?.trim()
      if (question && answer && question.length <= QUESTION_MAX && answer.length <= ANSWER_MAX) {
        const key = norm(question)
        if (!items.some((i) => i.kind === 'faq' && i.key === key)) {
          items.push({ kind: 'faq', key, payload: { question, answer } })
        }
      }
    }
  }

  // The whole About, only when the owner is bringing in the shortened one.
  const about = rows.find((r) => r.key === 'about')
  if (about?.full && ticked.has('about') && about.locked === null) {
    items.push({ kind: 'about_full', key: 'about', payload: { text: about.full.slice(0, HELD_TEXT_MAX) } })
  }

  // Photos past the room, when an upgrade adds more. The ones not picked now.
  if (photos && photos.room < photos.choices.length) {
    const more = photos.nextLimit === null ? MAX_HELD_PHOTOS : photos.nextLimit - (photos.limit ?? 0)
    if (photos.limit !== null && more > 0) {
      const picked = new Set(photos.picked)
      const rest = photos.choices
        .filter((p) => !picked.has(p.url) && /^https:\/\//i.test(p.url) && p.url.length <= HELD_KEY_MAX)
        .slice(0, Math.min(more, MAX_HELD_PHOTOS))
      for (const p of rest) items.push({ kind: 'photo', key: p.url, payload: { url: p.url, alt: (p.alt ?? '').slice(0, 300) } })
    }
  }

  return items.slice(0, MAX_HELD_ITEMS)
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "7 Photos and 4 Social Links", "Your Full About", for the editor card and the sheet. */
export function heldSummary(held: readonly Pick<HeldItem, 'kind'>[]): string {
  const n = (k: HeldKind) => held.filter((h) => h.kind === k).length
  const parts = [
    n('photo') > 0 ? plural(n('photo'), 'Photo', 'Photos') : null,
    n('social') > 0 ? plural(n('social'), 'Social Link', 'Social Links') : null,
    n('faq') > 0 ? plural(n('faq'), 'Question', 'Questions') : null,
    n('about_full') > 0 ? 'Your Full About' : null,
  ].filter((p): p is string => p !== null)
  if (parts.length <= 1) return parts[0] ?? ''
  return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`
}

/** What the page's plan allows now, and what the page already has. */
export interface HeldAllowance {
  socialsAllowed: boolean
  /** Questions the plan has room for now, or null for no cap. */
  faqRoom: number | null
  /** Photos the plan has room for now. */
  photoRoom: number
  /** The plan's About limit, or null for none. */
  aboutLimit: number | null
  /** The page now: its About, socials by network and questions. */
  description: string | null
  socials: Partial<Record<string, string | null>>
  faqQuestions: readonly string[]
}

/**
 * Splits kept rows into what the plan takes now, what still waits for an
 * upgrade, and what's no longer needed (the owner added it another way, or
 * wrote their own About since) and can be dropped.
 */
export function heldAddable<T extends HeldItem>(
  held: readonly T[],
  a: HeldAllowance
): { now: T[]; waiting: T[]; stale: T[] } {
  const now: T[] = []
  const waiting: T[] = []
  const stale: T[] = []
  let faqs = 0
  let photos = 0
  const have = new Set(a.faqQuestions.map(norm))
  for (const h of held) {
    if (h.kind === 'social') {
      const set = a.socials[h.payload.network ?? h.key]
      if (set && set.trim()) stale.push(h)
      else (a.socialsAllowed ? now : waiting).push(h)
    } else if (h.kind === 'faq') {
      if (have.has(norm(h.payload.question))) stale.push(h)
      else if (a.faqRoom === null || faqs < a.faqRoom) {
        now.push(h)
        faqs += 1
      } else waiting.push(h)
    } else if (h.kind === 'photo') {
      if (photos < a.photoRoom) {
        now.push(h)
        photos += 1
      } else waiting.push(h)
    } else {
      const text = h.payload.text ?? ''
      if (!aboutStillShort(a.description, text)) stale.push(h)
      else if (a.aboutLimit === null || text.length <= a.aboutLimit) now.push(h)
      else waiting.push(h)
    }
  }
  return { now, waiting, stale }
}

/**
 * True while the page's About is still the shortened import (or empty), so the
 * whole one can replace it. Once the owner writes their own, it's theirs.
 */
export function aboutStillShort(current: string | null, full: string): boolean {
  const c = norm(current)
  const f = norm(full)
  if (!f || c === f) return false
  return c === '' || f.startsWith(c)
}

/** The form fields that add the kept socials and About in one content save. */
export function heldContentPairs(items: readonly HeldItem[]): [string, string][] {
  const pairs: [string, string][] = []
  for (const h of items) {
    if (h.kind === 'social') {
      const field = SOCIAL_FIELDS[h.payload.network as keyof typeof SOCIAL_FIELDS]
      if (field && h.payload.url) pairs.push([field, h.payload.url])
    } else if (h.kind === 'about_full' && h.payload.text) {
      pairs.push(['description', h.payload.text])
    }
  }
  return pairs
}

/** Checks a kept item from the client before it's stored. Null when it's not valid. */
export function cleanHeldItem(raw: unknown): HeldItem | null {
  if (!raw || typeof raw !== 'object') return null
  const { kind, key, payload } = raw as Record<string, unknown>
  if (typeof kind !== 'string' || !(HELD_KINDS as readonly string[]).includes(kind)) return null
  if (typeof key !== 'string' || key.length === 0 || key.length > HELD_KEY_MAX) return null
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null
  const p = payload as Record<string, unknown>
  const str = (k: string, max: number): string | null =>
    typeof p[k] === 'string' && (p[k] as string).length <= max ? (p[k] as string) : null
  const https = (v: string | null) => (v && /^https:\/\//i.test(v) ? v : null)
  switch (kind as HeldKind) {
    case 'social': {
      const url = https(str('url', HELD_KEY_MAX))
      if (!(key in SOCIAL_FIELDS) || str('network', 32) !== key || !url) return null
      return { kind: 'social', key, payload: { network: key, url } }
    }
    case 'faq': {
      const question = str('question', QUESTION_MAX)?.trim()
      const answer = str('answer', ANSWER_MAX)?.trim()
      if (!question || !answer || norm(question) !== key) return null
      return { kind: 'faq', key, payload: { question, answer } }
    }
    case 'photo': {
      const url = https(str('url', HELD_KEY_MAX))
      if (!url || url !== key) return null
      return { kind: 'photo', key, payload: { url, alt: str('alt', 300) ?? '' } }
    }
    case 'about_full': {
      const text = str('text', HELD_TEXT_MAX)?.trim()
      if (!text || key !== 'about') return null
      return { kind: 'about_full', key, payload: { text } }
    }
  }
}
