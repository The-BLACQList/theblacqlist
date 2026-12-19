// Ticket 404: Keep Shopping, one row on the Shop home for a signed-in shopper.
// Their saved items (3d) and the items from their paid orders, newest first,
// each item once. Nothing new is tracked: there is no recently viewed log.
//
// Pure, so it is unit-tested; the reads are in keepShoppingServer.ts.

import { saveKey } from './productSaves'

export const KEEP_SHOPPING_SIZE = 5

export interface KeepShoppingRow {
  kind: 'seller' | 'directory'
  id: string
  /** When it was saved or ordered. */
  at: string
}

/** Item keys, newest first, each once, up to `max`. */
export function keepShoppingKeys(rows: readonly KeepShoppingRow[], max = KEEP_SHOPPING_SIZE): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const r of [...rows].sort((a, b) => b.at.localeCompare(a.at))) {
    const k = saveKey(r)
    if (seen.has(k)) continue
    seen.add(k)
    out.push(k)
    if (out.length === max) break
  }
  return out
}
