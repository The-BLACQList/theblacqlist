import type { createServiceClient } from '@/lib/supabase/server'

type Service = ReturnType<typeof createServiceClient>

/** null = the count didn't load, so the page never says "None Waiting" by mistake. */
export type Count = number | null

export interface MarketplaceOverview {
  /** Requests for help our team decides, plus open card disputes with no evidence sent. */
  casesWaiting: Count
  brandClaims: Count
  /** New stores to approve, plus stores a shopper says aren't there. */
  stockists: Count
  products: { active: Count; draft: Count }
  services: { active: Count; draft: Count }
}

/**
 * Ticket 432: every number on the admin Marketplace page, counted over the
 * whole table. The page used to count only the newest 20 rows it had loaded.
 */
export async function marketplaceOverview(service: Service): Promise<MarketplaceOverview> {
  const head = { count: 'exact', head: true } as const
  const read = async (query: PromiseLike<{ count: number | null; error: unknown }>) => {
    const { count, error } = await query
    return error ? null : count
  }
  const byStatus = (table: 'marketplace_products' | 'marketplace_services', status: string) =>
    read(service.from(table).select('id', head).eq('status', status))
  const both = (a: Count, b: Count) => (a === null || b === null ? null : a + b)

  const [cases, disputes, brandClaims, newStores, reportedStores, pa, pd, sa, sd] =
    await Promise.all([
      read(
        service
          .from('order_cases')
          .select('id', head)
          .in('status', ['open', 'seller_responded'])
          .not('escalated_at', 'is', null)
      ),
      read(
        service
          .from('order_disputes')
          .select('id', head)
          .is('closed_at', null)
          .is('evidence_submitted_at', null)
      ),
      read(service.from('directory_brand_claims').select('id', head).eq('status', 'pending')),
      read(service.from('stockists').select('id', head).eq('status', 'pending')),
      read(
        service
          .from('stockists')
          .select('id', head)
          .eq('status', 'approved')
          .not('reported_missing_at', 'is', null)
      ),
      byStatus('marketplace_products', 'active'),
      byStatus('marketplace_products', 'draft'),
      byStatus('marketplace_services', 'active'),
      byStatus('marketplace_services', 'draft'),
    ])

  return {
    casesWaiting: both(cases, disputes),
    brandClaims,
    stockists: both(newStores, reportedStores),
    products: { active: pa, draft: pd },
    services: { active: sa, draft: sd },
  }
}
