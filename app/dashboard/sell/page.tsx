import type { Metadata } from 'next'

import { requireOwner } from '@/lib/dashboard/guard'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { formatNoticeDate } from '@/lib/marketplace/moderation'
import { type InformDetails, type InformStatus } from '@/lib/marketplace/inform'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import {
  RETURN_POLICIES,
  RETURN_POLICY_LABELS,
  canSellFrom,
  loadSellerSetup,
  setupSteps,
  statusCard,
  type ReturnPolicy,
  type SetupStep,
  type StepKey,
} from '@/lib/marketplace/sellerSetup'
import { type InformInitial } from '@/components/marketplace/sell/SellerStepForms'
import { SellView } from '@/components/signed-in/shop/SellView'
import { SellingClosed, SellUpgrade } from '@/components/signed-in/shop/ShopGate'

// =============================================================================
// Sell in the Shop (ticket 224, board R3-5 A)
// =============================================================================
// Five steps with Done chips, a progress line, one status card above them,
// and How Selling Works at the side. Stripe holds the bank and tax details;
// this page never sees them.
//
// Seller walk, 2026-12-15 (redesign B): only the step to do now is open. Done
// steps fold to one line with a check, and steps for later fold too, so the
// page reads as a short list. Each one still opens with a tap, so a seller can
// set up shipping and returns while Stripe checks their details.
// =============================================================================

export const metadata: Metadata = { title: 'Sell in the Shop | Dashboard' }
export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<{ listing?: string; stripe?: string }>
}

const STEP_TITLES: Record<StepKey, string> = {
  agreement: 'Seller Agreement',
  payouts: 'Payouts With Stripe',
  shipping: 'Shipping',
  returns: 'Return Policy',
  product: 'Your First Product',
}

/** The one line a folded step shows beside its title. */
function stepSummary(step: SetupStep, f: { acceptedAt: string | null; profiles: number; products: number; returns: string | null }) {
  if (step.state === 'done') {
    switch (step.key) {
      case 'agreement':
        return f.acceptedAt ? `Accepted ${formatNoticeDate(new Date(f.acceptedAt))}` : 'Accepted'
      case 'payouts':
        return 'Weekly, on Mondays'
      case 'shipping':
        return `${f.profiles} ${f.profiles === 1 ? 'Profile' : 'Profiles'} Saved`
      case 'returns':
        return f.returns
      case 'product':
        return `${f.products} Added`
    }
  }
  if (step.state === 'todo' && step.key === 'payouts') return 'After the Seller Agreement'
  return null
}

function informInitial(details: unknown, email: string | null, phone: string | null): InformInitial {
  const d = (details && typeof details === 'object' ? details : {}) as Partial<InformDetails>
  return {
    legal_name: d.legal_name ?? '',
    line1: d.address?.line1 ?? '',
    line2: d.address?.line2 ?? '',
    city: d.address?.city ?? '',
    state: d.address?.state ?? '',
    postal_code: d.address?.postal_code ?? '',
    contact_email: email ?? '',
    contact_phone: phone ?? '',
    home_address_only: d.home_address_only ?? false,
    personal_phone_only: d.personal_phone_only ?? false,
  }
}

export default async function SellPage({ searchParams }: Props) {
  const owner = await requireOwner()
  const { listing: wanted, stripe: stripeBack } = await searchParams

  if (!sellingOpen()) {
    return <SellingClosed title="Sell in the Shop" />
  }

  const supabase = await createClient()
  const { data: listings } = await supabase
    .from('listings')
    .select('id, name, tier')
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .order('name')
  const pages = listings ?? []
  const chosen =
    pages.find((l) => l.id === wanted) ?? pages.find((l) => canSellFrom(l)) ?? pages[0] ?? null

  if (!chosen) return null

  if (!canSellFrom(chosen)) {
    return (
      <SellUpgrade
        title="Sell in the Shop"
        pages={pages}
        pageId={chosen.id}
        hrefFor={(id) => `/dashboard/sell?listing=${id}`}
        cardTestId="sell-upgrade"
        chooserTestId="sell-page-chooser"
      />
    )
  }

  const service = createServiceClient()
  const facts = await loadSellerSetup(service, chosen.id)
  const steps = setupSteps(facts)
  const card = statusCard(facts, steps)
  const doneCount = steps.filter((s) => s.state === 'done').length
  const a = facts.account
  const returnPolicy = (RETURN_POLICIES as readonly string[]).includes(a?.return_policy ?? '')
    ? (a!.return_policy as ReturnPolicy)
    : null
  const informStatus = (a?.inform_status ?? 'not_required') as InformStatus
  const showInform = informStatus !== 'not_required'

  const summaryOf = (step: SetupStep) =>
    stepSummary(step, {
      acceptedAt: a?.agreement_accepted_at ?? null,
      profiles: facts.shippingProfiles,
      products: facts.products,
      returns: returnPolicy ? RETURN_POLICY_LABELS[returnPolicy] : null,
    })
  const welcomeBack = stripeBack === 'back' && !card && doneCount < steps.length

  return (
    <SellView
      chosen={chosen}
      pages={pages}
      steps={steps.map((step) => ({ step, title: STEP_TITLES[step.key], summary: summaryOf(step) }))}
      card={card}
      welcomeBack={welcomeBack}
      acceptedAt={a?.agreement_accepted_at ?? null}
      stripeStarted={Boolean(a?.stripe_account_id)}
      disconnected={Boolean(a?.deauthorized_at)}
      returnPolicy={returnPolicy}
      inform={
        showInform
          ? {
              status: informStatus,
              initial: informInitial(a?.inform_details, a?.contact_email ?? null, a?.contact_phone ?? null),
            }
          : null
      }
    />
  )
}
