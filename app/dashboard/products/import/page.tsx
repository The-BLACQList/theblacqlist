import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'

import { requireOwner } from '@/lib/dashboard/guard'
import { createClient } from '@/lib/supabase/server'
import { isFeatureEnabled } from '@/lib/env'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { growthIsOpen, marketplaceAllowances } from '@/lib/marketplace/entitlements'
import { AllowanceNotice } from '@/components/marketplace/AllowanceNotice'
import { ShopifyImport } from '@/components/marketplace/sell/ShopifyImport'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { AllowanceLine } from '@/components/signed-in/owner/CatalogEditorFrame'
import { PAGE } from '@/components/signed-in/shop/buttons'

// =============================================================================
// Bring Your Shopify Products (ticket 360; Shop round 2, 2f)
// =============================================================================
// Paste the store link or upload the Shopify CSV, tick what to bring, and
// each product lands as a draft. Nothing goes live until the owner finishes
// it and sends it for review. One product per server call keeps each call
// short and lets the page show progress.
// =============================================================================

export const metadata: Metadata = { title: 'Import from Shopify | Dashboard' }
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface Props {
  searchParams: Promise<{ listing?: string }>
}

export default async function ImportProductsPage({ searchParams }: Props) {
  if (!sellingOpen()) redirect('/dashboard/products')

  const owner = await requireOwner()
  const { listing: wanted } = await searchParams
  const supabase = await createClient()

  const { data: listings } = await supabase
    .from('listings')
    .select('id, name, tier')
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .order('name', { ascending: true })

  const owned = listings ?? []
  const allowances = await marketplaceAllowances(owned.map((l) => ({ id: l.id, tier: l.tier })))
  const names = Object.fromEntries(owned.map((l) => [l.id, l.name]))
  const growthOpen = allowances.some((a) => !a.tierIncludesStorefront) ? await growthIsOpen() : false

  // Pages that can take products. Room is what the plan has left; existing
  // drafts update in place, so they don't count against it.
  const pages = allowances
    .filter((a) => a.canAddMore)
    .map((a) => ({ id: a.listingId, name: names[a.listingId] ?? '', room: a.limit === null ? null : Math.max(0, a.limit - a.used) }))

  const first = pages[0]
  const importer = first && (
    <ShopifyImport
      pages={pages}
      defaultListingId={wanted && UUID_RE.test(wanted) && pages.some((p) => p.id === wanted) ? wanted : first.id}
    />
  )

  if (isFeatureEnabled('signedInRefresh'))
    return (
      <div className={`${PAGE} pb-28`} data-testid="import-page">
        <PageHeader
          eyebrow="My Business"
          title="Bring Your Shopify Products"
          sub="Pick the products you want and they come in as drafts. Nothing goes live until you finish each one and send it for review."
          back={{ href: '/dashboard/products', label: 'Products' }}
        />
        {importer ?? <AllowanceLine allowances={allowances} names={names} kind="product" growthOpen={growthOpen} />}
      </div>
    )

  return (
    <div className="max-w-5xl space-y-6 pb-28" data-testid="import-page">
      <div>
        <Link
          href="/dashboard/products"
          className="mb-3 inline-flex items-center gap-1.5 font-subhead text-xs text-charcoal-faint hover:text-charcoal"
        >
          <ArrowLeft className="size-3" aria-hidden="true" />
          Back to Products
        </Link>
        <h1 className="font-headline text-2xl text-brand-black">Bring Your Shopify Products</h1>
        <p className="mt-0.5 max-w-2xl font-body text-sm text-charcoal-soft">
          Pick the products you want and they come in as drafts. Nothing goes live until you finish each one and send it
          for review.
        </p>
      </div>

      {importer ?? <AllowanceNotice allowances={allowances} names={names} kind="product" growthOpen={growthOpen} />}
    </div>
  )
}
