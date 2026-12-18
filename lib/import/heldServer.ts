import 'server-only'

import { createClient } from '@/lib/supabase/server'
import { cleanHeldItem, type HeldRow } from './held'

// Ticket 399: the page's kept finds, oldest first, for the editor's card.
// RLS shows only the owner's own. Any error (the table not there yet, a
// network blip) reads as nothing kept, so the editor never breaks on it.

interface Raw {
  id: string
  kind: string
  item_key: string
  payload: unknown
  found_at: string
}

export async function loadHeldFinds(listingId: string): Promise<HeldRow[]> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from('import_held' as never)
      .select('id, kind, item_key, payload, found_at')
      .eq('listing_id', listingId)
      .order('found_at', { ascending: true })
      .limit(200)
    if (error || !data) return []
    return (data as unknown as Raw[]).flatMap((r) => {
      const item = cleanHeldItem({ kind: r.kind, key: r.item_key, payload: r.payload })
      return item ? [{ ...item, id: r.id, foundAt: r.found_at }] : []
    })
  } catch {
    return []
  }
}
