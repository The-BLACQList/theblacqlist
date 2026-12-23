import type { Metadata } from 'next'

import { requireOwner } from '@/lib/dashboard/guard'
import { resolveMediaPath } from '@/lib/listings/coverImage'
import { slipDate } from '@/components/marketplace/orders/PackingSlip'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { RETURN_POLICIES, canSellFrom, type ReturnPolicy } from '@/lib/marketplace/sellerSetup'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { type SettingsProfile } from '@/components/marketplace/settings/ShopSettingsForms'
import { SellingClosed, SellUpgrade } from '@/components/signed-in/shop/ShopGate'
import { ShopSettingsView } from '@/components/signed-in/shop/ShopSettingsView'

// =============================================================================
// Shop Settings (Shop round 2, track 2e; founder 2026-12-15)
// =============================================================================
// "Ease of use is paramount." What a seller sets once and changes now and
// then, on one page: Vacation Mode, the logo, banner and About This Shop,
// shipping profiles, and returns. Products, orders and payouts have their own
// pages in the Your Shop group.
//
// Reads: the page and its profiles and products under the owner's client
// (RLS); seller_accounts with the service role, scoped to the page the
// owner's client returned, as the sell page does.
// =============================================================================

export const metadata: Metadata = { title: 'Shop Settings | Dashboard' }
export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<{ listing?: string }>
}

const SECTIONS = [
  ['vacation', 'Vacation Mode'],
  ['look', 'Logo and Banner'],
  ['about', 'About This Shop'],
  ['shipping', 'Shipping'],
  ['returns', 'Returns'],
] as const

export default async function ShopSettingsPage({ searchParams }: Props) {
  const owner = await requireOwner()
  const { listing: wanted } = await searchParams


  if (!sellingOpen()) {
    return <SellingClosed title="Shop Settings" />
  }

  const supabase = await createClient()
  const { data: listings } = await supabase
    .from('listings')
    .select('id, name, tier, slug, entity_type, trust_tier, logo_path, cover_image_path')
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .order('name')
  const pages = listings ?? []
  const chosen = pages.find((l) => l.id === wanted) ?? pages.find((l) => canSellFrom(l)) ?? pages[0] ?? null
  if (!chosen) return null

  if (!canSellFrom(chosen)) {
    return (
      <SellUpgrade
        title="Shop Settings"
        pages={pages}
        pageId={chosen.id}
        hrefFor={(id) => `/dashboard/shop/settings?listing=${id}`}
        testId="shop-settings"
        chooserTestId="settings-page-chooser"
      />
    )
  }

  const [{ data: account }, { data: profileRows }, { data: productRows }] = await Promise.all([
    createServiceClient()
      .from('seller_accounts')
      .select('return_policy, return_note, shop_about, vacation_mode, vacation_note, vacation_started_at')
      .eq('listing_id', chosen.id)
      .maybeSingle(),
    supabase
      .from('shipping_profiles')
      .select('id, name, base_cents, additional_item_cents, free_over_cents, processing_days_min, processing_days_max, is_default')
      .eq('listing_id', chosen.id)
      .order('is_default', { ascending: false })
      .order('name', { ascending: true }),
    supabase.from('marketplace_products').select('shipping_profile_id').eq('listing_id', chosen.id).not('shipping_profile_id', 'is', null),
  ])

  const profiles = (profileRows ?? []) as SettingsProfile[]
  const using = new Map<string, number>()
  for (const r of productRows ?? []) {
    if (r.shipping_profile_id) using.set(r.shipping_profile_id, (using.get(r.shipping_profile_id) ?? 0) + 1)
  }
  const policy = (RETURN_POLICIES as readonly string[]).includes(account?.return_policy ?? '')
    ? (account!.return_policy as ReturnPolicy)
    : null
  const away = Boolean(account?.vacation_mode)

  return (
    <ShopSettingsView
      chosen={chosen}
      pages={pages}
      sections={SECTIONS}
      vacation={{
        on: away,
        since: account?.vacation_started_at ? slipDate(account.vacation_started_at) : null,
        note: account?.vacation_note ?? null,
      }}
      look={{
        logoUrl: resolveMediaPath(chosen.logo_path),
        bannerUrl: resolveMediaPath(chosen.cover_image_path),
        creator: chosen.entity_type === 'creator',
        claimed: chosen.trust_tier !== 'unclaimed',
      }}
      about={account?.shop_about ?? null}
      profiles={profiles}
      using={using}
      returns={{ policy, note: account?.return_note ?? null }}
    />
  )
}
