import type { Metadata } from 'next'
import Link from 'next/link'
import { Palmtree } from 'lucide-react'

import { requireOwner } from '@/lib/dashboard/guard'
import { isFeatureEnabled } from '@/lib/env'
import { resolveMediaPath } from '@/lib/listings/coverImage'
import { slipDate } from '@/components/marketplace/orders/PackingSlip'
import { sellingOpen, UPGRADE_TO_SELL } from '@/lib/marketplace/sellerAccess'
import { RETURN_POLICIES, canSellFrom, type ReturnPolicy } from '@/lib/marketplace/sellerSetup'
import { profileSummary } from '@/lib/marketplace/shopSettings'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import {
  AddProfileForm,
  ProfileActions,
  ReturnsForm,
  ShopAboutForm,
  VacationForm,
  type SettingsProfile,
} from '@/components/marketplace/settings/ShopSettingsForms'
import { ShopLook } from '@/components/marketplace/settings/ShopLook'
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

const CARD = 'rounded-2xl border border-charcoal/10 bg-white'
const SECTIONS = [
  ['vacation', 'Vacation Mode'],
  ['look', 'Logo and Banner'],
  ['about', 'About This Shop'],
  ['shipping', 'Shipping'],
  ['returns', 'Returns'],
] as const

function Section({ id, title, intro, children }: { id: string; title: string; intro: string; children: React.ReactNode }) {
  return (
    <section id={id} className={`${CARD} scroll-mt-24`} aria-labelledby={`${id}-heading`} data-testid={`settings-section-${id}`}>
      <div className="border-b border-charcoal/8 px-5 py-4">
        <h2 id={`${id}-heading`} className="font-headline text-lg text-brand-black">
          {title}
        </h2>
        <p className="mt-0.5 font-body text-sm text-charcoal-soft">{intro}</p>
      </div>
      <div className="px-5 py-5">{children}</div>
    </section>
  )
}

export default async function ShopSettingsPage({ searchParams }: Props) {
  const owner = await requireOwner()
  const { listing: wanted } = await searchParams

  // Ticket 430: the new look, behind FEATURE_SIGNED_IN_REFRESH.
  const newLook = isFeatureEnabled('signedInRefresh')

  if (!sellingOpen()) {
    if (newLook) return <SellingClosed title="Shop Settings" />
    return (
      <div className="max-w-3xl">
        <h1 className="font-headline text-2xl text-brand-black">Shop Settings</h1>
        <p className="mt-2 font-body text-sm text-charcoal-soft">Selling in the Shop is not open yet. We will email you when it is.</p>
      </div>
    )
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

  const chooser =
    pages.length > 1 ? (
      <nav aria-label="Choose a Page" className="flex flex-wrap gap-2" data-testid="settings-page-chooser">
        {pages.map((l) => (
          <Link
            key={l.id}
            href={`/dashboard/shop/settings?listing=${l.id}`}
            aria-current={l.id === chosen.id ? 'page' : undefined}
            className={`inline-flex min-h-[36px] items-center rounded-full border px-4 font-subhead text-xs font-semibold ${
              l.id === chosen.id ? 'border-amber-gold bg-amber-50 text-brand-black' : 'border-charcoal/15 bg-white text-charcoal'
            }`}
          >
            {l.name}
          </Link>
        ))}
      </nav>
    ) : null

  if (!canSellFrom(chosen)) {
    if (newLook)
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
    return (
      <div className="max-w-3xl space-y-5" data-testid="shop-settings">
        <h1 className="font-headline text-2xl text-brand-black">Shop Settings</h1>
        {chooser}
        <div className={`${CARD} p-5`}>
          <p className="font-subhead text-base font-bold text-brand-black">{UPGRADE_TO_SELL}</p>
          <Link
            href={`/dashboard/upgrade?page=${chosen.id}`}
            className="mt-4 inline-flex min-h-[44px] items-center rounded-full bg-amber-gold px-5 font-subhead text-sm font-bold text-brand-black hover:bg-light-gold"
          >
            See Plans
          </Link>
        </div>
      </div>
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

  if (newLook)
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

  return (
    <div className="max-w-3xl space-y-6" data-testid="shop-settings">
      <div>
        <h1 className="font-headline text-2xl text-brand-black">Shop Settings</h1>
        <p className="mt-0.5 font-body text-sm text-charcoal-soft">{chosen.name}</p>
      </div>
      {chooser}

      <nav aria-label="Settings Sections" className="flex flex-wrap gap-2">
        {SECTIONS.map(([id, label]) => (
          <a
            key={id}
            href={`#${id}`}
            className="inline-flex min-h-[36px] items-center rounded-full bg-off-white px-4 font-subhead text-xs font-semibold text-charcoal hover:bg-charcoal/10"
          >
            {label}
          </a>
        ))}
      </nav>

      <Section
        id="vacation"
        title="Vacation Mode"
        intro="Away for a while? Your items leave the Shop until you turn this off. Orders you already have still need to ship."
      >
        {away && (
          <div className="mb-4 flex items-start gap-3 rounded-xl border border-amber-gold/60 bg-amber-50 p-4" data-testid="settings-vacation-banner">
            <Palmtree className="mt-0.5 size-5 shrink-0 text-amber" aria-hidden="true" />
            <div>
              <p className="font-subhead text-sm font-bold text-brand-black">
                Vacation Mode Is On{account?.vacation_started_at ? ` Since ${slipDate(account.vacation_started_at)}` : ''}
              </p>
              <p className="font-body text-sm text-charcoal">Shoppers can&apos;t buy your items. Your storefront shows your note.</p>
            </div>
          </div>
        )}
        <VacationForm listingId={chosen.id} on={away} note={account?.vacation_note ?? null} />
      </Section>

      <Section id="look" title="Logo and Banner" intro="The same logo and banner as your page. A change here shows in both places.">
        <ShopLook
          listingId={chosen.id}
          logoUrl={resolveMediaPath(chosen.logo_path)}
          bannerUrl={resolveMediaPath(chosen.cover_image_path)}
          creator={chosen.entity_type === 'creator'}
          claimed={chosen.trust_tier !== 'unclaimed'}
        />
      </Section>

      <Section id="about" title="About This Shop" intro="A few lines at the top of your storefront. Shoppers like knowing who makes what they buy.">
        <ShopAboutForm listingId={chosen.id} about={account?.shop_about ?? null} />
      </Section>

      <Section
        id="shipping"
        title="Shipping"
        intro="Each product uses one shipping profile. New products start on your default."
      >
        <ul className="space-y-4" data-testid="settings-profiles">
          {profiles.map((p) => (
            <li key={p.id} className="rounded-xl border border-charcoal/10 p-4" data-testid="settings-profile" data-profile-id={p.id} data-default={p.is_default}>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <p className="font-subhead text-base font-bold text-brand-black">{p.name}</p>
                {p.is_default && (
                  <span className="rounded-full bg-brand-black px-2.5 py-0.5 font-subhead text-[11px] font-semibold text-gold" data-testid="settings-profile-default-badge">
                    Default
                  </span>
                )}
                <span className="ml-auto font-body text-xs text-charcoal-soft" data-testid="settings-profile-using">
                  {(using.get(p.id) ?? 0) === 1 ? '1 Product' : `${using.get(p.id) ?? 0} Products`}
                </span>
              </div>
              <p className="mb-3 font-body text-sm text-charcoal" data-testid="settings-profile-summary">
                {profileSummary(p)}
              </p>
              <ProfileActions
                listingId={chosen.id}
                profile={p}
                others={profiles.filter((o) => o.id !== p.id).map((o) => ({ id: o.id, name: o.name }))}
                productsUsing={using.get(p.id) ?? 0}
              />
            </li>
          ))}
        </ul>
        <div className={profiles.length ? 'mt-4' : ''}>
          <AddProfileForm listingId={chosen.id} first={profiles.length === 0} />
        </div>
      </Section>

      <Section id="returns" title="Returns" intro="Shoppers see your return policy on your products before they buy.">
        <ReturnsForm listingId={chosen.id} policy={policy} note={account?.return_note ?? null} />
      </Section>
    </div>
  )
}
