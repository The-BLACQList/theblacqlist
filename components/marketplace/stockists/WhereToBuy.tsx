import { isFeatureEnabled } from '@/lib/env'
import { loadProductStockists, ownerPanelRow, type StockistProduct } from '@/lib/marketplace/stockists'
import { createClient } from '@/lib/supabase/server'

import { WhereToBuyPanel } from './WhereToBuyPanel'

// Ticket 213: loads one product's stockist rows on the owner's own client, so
// RLS (stockists_owner_read) decides what they see, then renders the panel.
export async function WhereToBuy({
  product,
  returnPath,
  compact,
}: {
  product: StockistProduct
  returnPath: string
  compact?: boolean
}) {
  if (!isFeatureEnabled('marketplaceOpen')) return null
  const rows = await loadProductStockists(await createClient(), product)
  return (
    <WhereToBuyPanel
      productKind={product.kind}
      productId={product.id}
      returnPath={returnPath}
      rows={rows.map((r) => ownerPanelRow(r))}
      compact={compact}
    />
  )
}
