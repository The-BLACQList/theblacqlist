// Ticket 211: one product URL space for seller items and directory items.
//
// Ticket 217 serves both from /marketplace/products/[slug], so a global_slug
// must be unique across marketplace_products AND directory_products. Each table
// has its own UNIQUE constraint; nothing in the database spans the two, so every
// insert into either table asks here first.

import type { SupabaseClient } from '@supabase/supabase-js'

import type { Database } from '@/lib/supabase/types'

type Client = SupabaseClient<Database>

/** True when either table already uses the slug (ignoring the row being edited). */
export async function globalSlugTaken(client: Client, slug: string, exceptId?: string): Promise<boolean> {
  const [seller, directory] = await Promise.all([
    client.from('marketplace_products').select('id').eq('global_slug', slug).limit(2),
    client.from('directory_products').select('id').eq('global_slug', slug).limit(2),
  ])
  if (seller.error || directory.error) throw seller.error ?? directory.error
  const ids = [...(seller.data ?? []), ...(directory.data ?? [])].map((r) => r.id)
  return ids.some((id) => id !== exceptId)
}

/**
 * The first free slug from `base`: base, then base-2, base-3 …, then a time
 * suffix. Needs a client that can see every row (the service role), or a
 * hidden row's slug would look free.
 */
export async function uniqueGlobalSlug(client: Client, base: string): Promise<string> {
  const root = base || `product-${Date.now().toString(36)}`
  for (let n = 1; n <= 5; n++) {
    const candidate = n === 1 ? root : `${root}-${n}`
    if (!(await globalSlugTaken(client, candidate))) return candidate
  }
  return `${root}-${Date.now().toString(36)}`
}
