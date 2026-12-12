// Ticket 219: between Shop My List's rows (218) and a saved list's items.
// Pure, so the page and the tests share it.

import { currentProduct, type ListRow } from '@/lib/ai/cue/shopList'

import type { ActiveList, SavedListItem } from './shared'

/**
 * The list to save: each line still on the page, in order, with the item it
 * shows now (the swap or the choice) and the variant picked for a seller
 * item. A line with nothing picked saves its text alone.
 */
export function itemsFromRows(
  rows: readonly ListRow[],
  picks: Readonly<Record<number, number>>,
  removed: ReadonlySet<number>,
  variantPicks: Readonly<Record<string, string>>
): SavedListItem[] {
  return [...rows]
    .sort((a, b) => a.index - b.index)
    .filter((row) => !removed.has(row.index))
    .map((row) => {
      const product = currentProduct(row, picks[row.index])
      if (!product) return { text: row.line, chosen_kind: null, chosen_id: null }
      const variant = product.kind === 'seller' ? (variantPicks[product.id] ?? null) : null
      return {
        text: row.line,
        chosen_kind: product.kind,
        chosen_id: product.id,
        ...(variant ? { chosen_variant_id: variant } : {}),
      }
    })
}

/**
 * Shopping a saved list again: the option that is the item saved for this
 * line, if the check offered it. undefined leaves the row as the check
 * ordered it.
 */
export function savedPick(row: ListRow, active: ActiveList | null): number | undefined {
  if (!active || (row.status !== 'matched' && row.status !== 'choices')) return undefined
  const saved = active.items[row.index]
  if (!saved || saved.text !== row.line || !saved.chosen_id) return undefined
  const i = row.options.findIndex((p) => p.kind === saved.chosen_kind && p.id === saved.chosen_id)
  return i >= 0 ? i : undefined
}

/** The saved variant picks for the seller items the check offered. */
export function savedVariantPicks(active: ActiveList | null): Record<string, string> {
  const out: Record<string, string> = {}
  for (const item of active?.items ?? []) {
    if (item.chosen_kind === 'seller' && item.chosen_id && item.chosen_variant_id) {
      out[item.chosen_id] = item.chosen_variant_id
    }
  }
  return out
}
