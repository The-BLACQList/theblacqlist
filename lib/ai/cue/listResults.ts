// Ticket 407: Back from a product page returns to the same Shop My List
// results. The last check's rows and the shopper's choices are kept in this
// tab's sessionStorage, for the same list lines, for 30 minutes. Nothing
// leaves the browser, and a new list, a closed tab or an old check starts a
// fresh one.

import type { ListRow } from './shopList'

export const LIST_RESULTS_KEY = 'bq_list_results_v1'
/** A kept check is reused for this long. */
export const LIST_RESULTS_TTL_MS = 30 * 60 * 1000

export interface KeptResults {
  /** The working list now: the key. Remove from List changes it after the check. */
  lines: string[]
  /** The lines the check ran on; rows' indexes point into these. */
  checked: string[]
  /** The shopper's store ids when the check ran. */
  stores: string[]
  rows: ListRow[]
  picks: Record<number, number>
  removed: number[]
  skipped: number[]
  variantPicks: Record<string, string>
  /** Stockist rows reported from this page: id → when. */
  reported: Record<string, string>
}

function session(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage
  } catch {
    return null
  }
}

export function writeListResults(r: KeptResults, now = Date.now()): void {
  try {
    session()?.setItem(LIST_RESULTS_KEY, JSON.stringify({ v: 1, at: now, ...r }))
  } catch {
    // Full or blocked: Back runs the check again, as before.
  }
}

const sameLines = (a: readonly unknown[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i])

/** The kept check for exactly these lines, or null. */
export function readListResults(lines: readonly string[], now = Date.now()): KeptResults | null {
  try {
    const raw = session()?.getItem(LIST_RESULTS_KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as Partial<KeptResults> & { v?: unknown; at?: unknown }
    if (v.v !== 1 || typeof v.at !== 'number' || now - v.at > LIST_RESULTS_TTL_MS || now < v.at) return null
    if (!Array.isArray(v.lines) || !sameLines(v.lines, lines) || !Array.isArray(v.rows) || v.rows.length === 0) return null
    const nums = (x: unknown) => (Array.isArray(x) ? x.filter((n): n is number => typeof n === 'number') : [])
    const strs = (x: unknown): string[] => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : [])
    const rec = <T,>(x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, T>) : {})
    return {
      lines: [...lines],
      checked: Array.isArray(v.checked) ? strs(v.checked) : [...lines],
      stores: strs(v.stores),
      rows: v.rows as ListRow[],
      picks: rec<number>(v.picks) as Record<number, number>,
      removed: nums(v.removed),
      skipped: nums(v.skipped),
      variantPicks: rec<string>(v.variantPicks),
      reported: rec<string>(v.reported),
    }
  } catch {
    return null
  }
}
