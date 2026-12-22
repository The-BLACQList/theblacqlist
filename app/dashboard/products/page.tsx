import type { Metadata } from 'next'
import Link from 'next/link'
import { Plus, Package, ExternalLink, EyeOff } from 'lucide-react'

import { requireOwner } from '@/lib/dashboard/guard'
import { createClient } from '@/lib/supabase/server'
import { CreatedBanner } from '@/components/marketplace/CreatedBanner'
import { HiddenContentNotice } from '@/components/dashboard/HiddenContentNotice'
import { sellsPublicly } from '@/lib/marketplace/visibility'
import { growthIsOpen } from '@/lib/marketplace/entitlements'
import { STOREFRONT_HIDDEN_FOOTNOTE } from '@/lib/stripe/downgrade'
import { isFeatureEnabled } from '@/lib/env'
import { CatalogListView } from '@/components/signed-in/owner/CatalogListView'
import { listPrice } from '@/components/signed-in/owner/catalogWords'

export const metadata: Metadata = { title: 'Products | Dashboard' }

interface Props {
  searchParams: Promise<{ created?: string }>
}

const STATUS_STYLES: Record<string, string> = {
  active: 'bg-green-100 text-green-700',
  draft: 'bg-charcoal/10 text-charcoal-soft',
  archived: 'bg-amber-100 text-amber-700',
}

export default async function DashboardProductsPage({ searchParams }: Props) {
  const owner = await requireOwner()
  const supabase = await createClient()
  const { created } = await searchParams

  // Fetch owner's listing IDs
  const { data: listings } = await supabase
    .from('listings')
    .select('id, name, tier')
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)

  const listingIds = (listings ?? []).map((l) => l.id)
  const listingNameById: Record<string, string> = {}
  for (const l of listings ?? []) listingNameById[l.id] = l.name
  // Ticket 105: a page below Growth keeps its items, hidden from the public.
  const hiddenListingIds = new Set(
    (listings ?? []).filter((l) => !sellsPublicly(l.tier)).map((l) => l.id)
  )

  const { data: rows } =
    listingIds.length > 0
      ? await supabase
          .from('marketplace_products')
          .select('id, name, global_slug, status, price_cents, price_display_text, listing_id')
          .in('listing_id', listingIds)
          .order('created_at', { ascending: false })
      : { data: [] }

  const products = (rows ?? []).map((p) => ({
    ...p,
    listing_name: listingNameById[p.listing_id] ?? '—',
    hidden: p.status === 'active' && hiddenListingIds.has(p.listing_id),
  }))

  function formatPrice(cents: number): string {
    return (cents / 100).toLocaleString('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    })
  }

  const hiddenCount = products.filter((x) => x.hidden).length
  // Hidden items sit on pages below Growth, so Growth shows them again (ticket 143).
  const offerGrowth = hiddenCount > 0 && (await growthIsOpen())

  // Ticket 425 (Signed-In Refresh): the List template. Off, the page below is unchanged.
  if (isFeatureEnabled('signedInRefresh')) {
    return (
      <CatalogListView
        kind="product"
        rows={products.map((p) => ({
          id: p.id,
          name: p.name,
          slug: p.global_slug,
          status: p.status,
          listingName: listingNameById[p.listing_id] ?? 'Unknown Page',
          price: p.price_display_text ?? (p.price_cents ? listPrice(p.price_cents) : null),
          hidden: p.hidden,
        }))}
        created={created}
        hiddenCount={hiddenCount}
        hiddenFootnote={STOREFRONT_HIDDEN_FOOTNOTE}
        offerGrowth={offerGrowth}
      />
    )
  }

  return (
    <div className="max-w-4xl space-y-6">
      <CreatedBanner status={created} kind="product" />
      <HiddenContentNotice
        counts={hiddenCount > 0 ? [{ kind: 'products', hidden: hiddenCount, limit: 0 }] : []}
        footnote={STOREFRONT_HIDDEN_FOOTNOTE}
        offerGrowth={offerGrowth}
      />

      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-headline text-2xl text-brand-black">Products</h1>
          <p className="font-body text-sm text-charcoal-soft mt-0.5">
            Manage your marketplace products.
          </p>
        </div>
        <Link
          href="/dashboard/products/new"
          className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-amber-gold text-brand-black font-subhead font-bold text-sm hover:bg-light-gold transition-colors min-h-[44px]"
        >
          <Plus className="size-4 shrink-0" aria-hidden="true" />
          Add Product
        </Link>
      </div>

      {products.length === 0 ? (
        <div className="rounded-xl border border-charcoal/10 bg-white py-16 text-center">
          <Package className="size-12 text-charcoal/20 mx-auto mb-4" aria-hidden="true" />
          <p className="font-headline text-lg text-brand-black">No products yet</p>
          <p className="font-body text-sm text-charcoal-soft mt-2 max-w-xs mx-auto">
            Add your first product to start selling in the marketplace.
          </p>
          <Link
            href="/dashboard/products/new"
            className="inline-flex items-center gap-2 h-10 px-5 mt-5 rounded-full bg-amber-gold text-brand-black font-subhead font-bold text-sm hover:bg-light-gold transition-colors min-h-[44px]"
          >
            <Plus className="size-4 shrink-0" aria-hidden="true" />
            Add Your First Product
          </Link>
        </div>
      ) : (
        <div className="rounded-xl border border-charcoal/10 bg-white overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-charcoal/10 bg-pale-lavender/40">
                <th className="px-5 py-3 text-left font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide">
                  Product
                </th>
                <th className="px-5 py-3 text-left font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide hidden sm:table-cell">
                  Listing
                </th>
                <th className="px-5 py-3 text-left font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide hidden md:table-cell">
                  Price
                </th>
                <th className="px-5 py-3 text-left font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide">
                  Status
                </th>
                <th className="px-5 py-3 text-right font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal/5">
              {products.map((p) => (
                <tr key={p.id} className="hover:bg-pale-lavender/20 transition-colors">
                  <td className="px-5 py-4">
                    <p className="font-subhead text-sm font-semibold text-brand-black">{p.name}</p>
                  </td>
                  <td className="px-5 py-4 hidden sm:table-cell">
                    <p className="font-body text-xs text-charcoal-soft">{p.listing_name}</p>
                  </td>
                  <td className="px-5 py-4 hidden md:table-cell">
                    <p className="font-body text-xs text-charcoal-soft">
                      {p.price_display_text ?? (p.price_cents ? formatPrice(p.price_cents) : '—')}
                    </p>
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full font-subhead text-xs font-semibold ${STATUS_STYLES[p.status] ?? 'bg-charcoal/10 text-charcoal-soft'}`}
                    >
                      {p.status}
                    </span>
                    {p.hidden && (
                      <span className="ml-1.5 inline-flex items-center gap-1 rounded-full bg-pale-lavender px-2 py-0.5 font-subhead text-xs font-semibold text-charcoal">
                        <EyeOff className="size-3" aria-hidden="true" />
                        Hidden on your page
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center justify-end gap-2">
                      {p.status === 'active' && !p.hidden && p.global_slug && (
                        <Link
                          href={`/marketplace/products/${p.global_slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="View public product page"
                          className="inline-flex items-center justify-center size-8 rounded-lg text-charcoal-faint hover:text-charcoal hover:bg-charcoal/5 transition-colors"
                        >
                          <ExternalLink className="size-4" aria-hidden="true" />
                        </Link>
                      )}
                      <Link
                        href={`/dashboard/products/${p.id}/edit`}
                        className="inline-flex items-center h-8 px-3 rounded-lg bg-charcoal/10 text-brand-black font-subhead font-semibold text-xs hover:bg-charcoal/20 transition-colors"
                      >
                        Edit
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
