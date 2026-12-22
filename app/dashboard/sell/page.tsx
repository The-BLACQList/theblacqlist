import type { Metadata } from 'next'
import Link from 'next/link'
import { AlertTriangle, Check, ChevronDown, Clock, ShieldCheck } from 'lucide-react'

import { requireOwner } from '@/lib/dashboard/guard'
import { isFeatureEnabled } from '@/lib/env'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { formatNoticeDate } from '@/lib/marketplace/moderation'
import { INFORM_STATUS_LABELS, type InformDetails, type InformStatus } from '@/lib/marketplace/inform'
import { sellingOpen, UPGRADE_TO_SELL } from '@/lib/marketplace/sellerAccess'
import { SELLER_AGREEMENT_MARKDOWN, SELLER_AGREEMENT_VERSION } from '@/lib/marketplace/sellerAgreementText'
import {
  FIRST_REVIEW_COUNT,
  RETURN_POLICIES,
  RETURN_POLICY_LABELS,
  canSellFrom,
  loadSellerSetup,
  setupSteps,
  statusCard,
  type ReturnPolicy,
  type SetupStep,
  type StatusCard,
  type StepKey,
} from '@/lib/marketplace/sellerSetup'
import { AgreementText } from '@/components/marketplace/sell/AgreementText'
import {
  AgreementForm,
  InformDetailsForm,
  ReturnPolicyForm,
  SeePayoutsForm,
  ShippingProfileForm,
  StartPayoutsForm,
  type InformInitial,
} from '@/components/marketplace/sell/SellerStepForms'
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

const CARD = 'rounded-xl border border-charcoal/10 bg-white p-5'

function StepChip({ step }: { step: SetupStep }) {
  if (step.state === 'done')
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2.5 py-0.5 font-subhead text-xs font-semibold text-green-700">
        <Check className="size-3" aria-hidden="true" />
        Done
      </span>
    )
  if (step.state === 'waiting')
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-pale-lavender px-2.5 py-0.5 font-subhead text-xs font-semibold text-charcoal">
        <Clock className="size-3" aria-hidden="true" />
        With Stripe
      </span>
    )
  if (step.state === 'next')
    return (
      <span className="inline-flex rounded-full bg-amber-gold/30 px-2.5 py-0.5 font-subhead text-xs font-semibold text-brand-black">
        Next
      </span>
    )
  return null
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

function StatusBanner({ card }: { card: NonNullable<StatusCard> }) {
  const base = 'flex items-start gap-3 rounded-xl px-5 py-4 font-body text-sm'
  switch (card.kind) {
    case 'payouts_paused':
      return (
        <div role="status" className={`${base} bg-red-50 text-red-800`} data-sell-status="payouts_paused">
          <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-subhead font-bold">Payouts Paused: Stripe Needs {card.needs[0]}</p>
            <p className="mt-1">
              {card.needs.length > 1 ? `Stripe also needs ${card.needs.slice(1).join(', ')}. ` : ''}
              Your products are out of the Shop until this is done. Use Continue With Stripe below.
            </p>
          </div>
        </div>
      )
    case 'payouts_checking':
      return (
        <div role="status" className={`${base} bg-pale-lavender/60 text-brand-black`} data-sell-status="payouts_checking">
          <Clock className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-subhead font-bold">Stripe Is Checking Your Details</p>
            <p className="mt-1">This usually takes a few minutes. We email you when payouts are on.</p>
          </div>
        </div>
      )
    case 'disconnected':
      return (
        <div role="status" className={`${base} bg-red-50 text-red-800`} data-sell-status="disconnected">
          <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-subhead font-bold">Your Stripe Account Was Disconnected</p>
            <p className="mt-1">Your products are out of the Shop. Contact us to connect it again.</p>
          </div>
        </div>
      )
    case 'agreement_update':
      return (
        <div role="status" className={`${base} bg-amber-50 text-brand-black`} data-sell-status="agreement_update">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <p className="font-subhead font-bold">Accept the Updated Seller Agreement to Get Paid</p>
            <p className="mt-1">
              We updated the Seller Agreement. Your products stay in the Shop, and your payouts wait until you accept
              the new version below.
            </p>
          </div>
        </div>
      )
    case 'inform_needed':
      return (
        <div role="status" className={`${base} bg-amber-50 text-brand-black`} data-sell-status="inform_needed">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <p className="font-subhead font-bold">{INFORM_STATUS_LABELS[card.status]}</p>
            <p className="mt-1">
              {card.status === 'suspended'
                ? 'Your sales in the Shop are paused until you add your seller details below. This is not a strike.'
                : `The law asks shops with 200 sales in a year for a few details. Please add them by ${
                    card.dueAt ? formatNoticeDate(card.dueAt) : 'the date in our email'
                  }.`}
            </p>
          </div>
        </div>
      )
    case 'in_review':
      return (
        <div role="status" className={`${base} bg-pale-lavender/60 text-brand-black`} data-sell-status="in_review">
          <ShieldCheck className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-subhead font-bold">In Review: Your First {FIRST_REVIEW_COUNT} Products</p>
            <p className="mt-1">
              We look at a new shop&rsquo;s first {FIRST_REVIEW_COUNT} products before they go live. {card.approved} of{' '}
              {FIRST_REVIEW_COUNT} approved so far.
            </p>
          </div>
        </div>
      )
    case 'selling':
      return (
        <div role="status" className={`${base} bg-green-50 text-green-800`} data-sell-status="selling">
          <Check className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <p className="font-subhead font-bold">You&rsquo;re Selling in the Shop</p>
        </div>
      )
  }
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

  // Ticket 430: the new look, behind FEATURE_SIGNED_IN_REFRESH.
  const newLook = isFeatureEnabled('signedInRefresh')

  if (!sellingOpen()) {
    if (newLook) return <SellingClosed title="Sell in the Shop" />
    return (
      <div className="max-w-3xl">
        <h1 className="font-headline text-2xl text-brand-black">Sell in the Shop</h1>
        <p className="mt-2 font-body text-sm text-charcoal-soft">Selling in the Shop is not open yet. We will email you when it is.</p>
      </div>
    )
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

  const chooser =
    pages.length > 1 ? (
      <nav aria-label="Choose a Page" className="flex flex-wrap gap-2" data-testid="sell-page-chooser">
        {pages.map((l) => (
          <Link
            key={l.id}
            href={`/dashboard/sell?listing=${l.id}`}
            aria-current={l.id === chosen?.id ? 'page' : undefined}
            className={`inline-flex min-h-[36px] items-center rounded-full border px-4 font-subhead text-xs font-semibold ${
              l.id === chosen?.id ? 'border-amber-gold bg-amber-50 text-brand-black' : 'border-charcoal/15 bg-white text-charcoal'
            }`}
          >
            {l.name}
          </Link>
        ))}
      </nav>
    ) : null

  if (!chosen) return null

  if (!canSellFrom(chosen)) {
    if (newLook)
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
    return (
      <div className="max-w-3xl space-y-5">
        <h1 className="font-headline text-2xl text-brand-black">Sell in the Shop</h1>
        {chooser}
        <div className={CARD} data-testid="sell-upgrade">
          <p className="font-subhead text-base font-bold text-brand-black">{UPGRADE_TO_SELL}</p>
          <p className="mt-1 font-body text-sm text-charcoal-soft">
            Growth and Premium pages get a storefront and can sell in the Shop with one cart.
          </p>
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

  if (newLook)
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

  function stepBody(step: SetupStep) {
    const id = chosen!.id
    switch (step.key) {
      case 'agreement':
        return step.state === 'done' ? (
          <p className="font-body text-sm text-charcoal-soft">
            Accepted {a?.agreement_accepted_at ? formatNoticeDate(new Date(a.agreement_accepted_at)) : ''}.
          </p>
        ) : (
          <div className="space-y-3">
            <p className="rounded-lg bg-amber-50 px-3 py-2 font-body text-xs text-charcoal" data-testid="sell-agreement-draft">
              Test Mode Draft. Our lawyer is still reviewing this text. You will be asked to accept the final version
              before real sales start.
            </p>
            <AgreementText markdown={SELLER_AGREEMENT_MARKDOWN} />
            <AgreementForm listingId={id} version={SELLER_AGREEMENT_VERSION} />
          </div>
        )
      case 'payouts':
        if (step.state === 'done')
          return (
            <div className="space-y-3">
              <p className="font-body text-sm text-charcoal-soft">Stripe pays your bank weekly, on Mondays.</p>
              <SeePayoutsForm listingId={id} />
            </div>
          )
        if (step.state === 'todo')
          return <p className="font-body text-sm text-charcoal-soft">Accept the Seller Agreement first.</p>
        return (
          <div className="space-y-3">
            <p className="font-body text-sm text-charcoal-soft">
              Stripe checks who you are and holds your bank and tax details. The BLACQList never sees your bank
              number.
            </p>
            {a?.deauthorized_at ? null : <StartPayoutsForm listingId={id} again={Boolean(a?.stripe_account_id)} />}
          </div>
        )
      case 'shipping':
        return step.state === 'done' ? (
          <p className="font-body text-sm text-charcoal-soft">
            {facts.shippingProfiles} shipping {facts.shippingProfiles === 1 ? 'profile' : 'profiles'} saved.
          </p>
        ) : (
          <ShippingProfileForm listingId={id} />
        )
      case 'returns':
        return <ReturnPolicyForm listingId={id} current={returnPolicy} />
      case 'product':
        return step.state === 'done' ? (
          <Link href="/dashboard/products" className="font-subhead text-sm font-semibold text-brand-black underline">
            See Your Products
          </Link>
        ) : (
          <Link
            href={`/dashboard/products/new?listing=${id}`}
            className="inline-flex min-h-[44px] items-center rounded-full bg-amber-gold px-5 font-subhead text-sm font-bold text-brand-black hover:bg-light-gold"
          >
            Add Your First Product
          </Link>
        )
    }
  }

  return (
    <div className="max-w-5xl space-y-5" data-testid="sell-page">
      <div>
        <h1 className="font-headline text-2xl text-brand-black">Sell in the Shop</h1>
        <p className="mt-0.5 font-body text-sm text-charcoal-soft">
          {chosen.name} · <span data-testid="sell-progress">{doneCount} of {steps.length} Done</span>
        </p>
      </div>
      {chooser}
      {welcomeBack && (
        <p role="status" className="rounded-lg bg-pale-lavender/60 px-4 py-3 font-body text-sm text-brand-black">
          Welcome Back. Stripe saved what you added.
        </p>
      )}
      {card && <StatusBanner card={card} />}

      <div className="grid gap-5 lg:grid-cols-[1fr_280px]">
        <ol className="space-y-4">
          {steps.map((step, i) => {
            const open = step.state === 'next' || step.state === 'waiting'
            const summary = summaryOf(step)
            return (
              <li
                key={step.key}
                className={`rounded-xl border bg-white ${open ? 'border-amber-gold/60 shadow-sm' : 'border-charcoal/10'}`}
                data-sell-step={step.key}
                data-sell-state={step.state}
              >
                {/* Keyed by state, so a step the seller opened folds again once it is done. */}
                <details key={step.state} open={open} className="group">
                  <summary
                    className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-5 py-3 hover:bg-charcoal/[0.03] [&::-webkit-details-marker]:hidden"
                    data-testid={`sell-step-toggle-${step.key}`}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      {step.state === 'done' ? (
                        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-green-700 text-white">
                          <Check className="size-3.5" aria-hidden="true" />
                        </span>
                      ) : (
                        <span
                          className={`grid size-6 shrink-0 place-items-center rounded-full font-subhead text-xs font-bold ${
                            open ? 'bg-amber-gold text-brand-black' : 'border-2 border-charcoal/20 text-charcoal-soft'
                          }`}
                          aria-hidden="true"
                        >
                          {i + 1}
                        </span>
                      )}
                      <span className="min-w-0">
                        <h2 className="font-subhead text-base font-bold text-brand-black">
                          <span className="sr-only">{i + 1}. </span>
                          {STEP_TITLES[step.key]}
                        </h2>
                        {summary && <span className="block truncate font-body text-sm text-charcoal-soft">{summary}</span>}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <StepChip step={step} />
                      <ChevronDown className="size-4 text-charcoal-soft transition-transform group-open:rotate-180" aria-hidden="true" />
                    </span>
                  </summary>
                  <div className="px-5 pb-5 pt-1">{stepBody(step)}</div>
                </details>
              </li>
            )
          })}
          {showInform && (
            <li className={CARD} data-sell-step="inform" data-inform-status={informStatus}>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="font-subhead text-base font-bold text-brand-black">Seller Details</h2>
                <span className="rounded-full bg-charcoal/10 px-2.5 py-0.5 font-subhead text-xs font-semibold text-charcoal">
                  {INFORM_STATUS_LABELS[informStatus]}
                </span>
              </div>
              <p className="mb-3 font-body text-sm text-charcoal-soft">
                A US law (the INFORM Consumers Act) asks shops with 200 or more sales and $5,000 in a year for these
                details, checked again once a year. Stripe already holds your bank and tax details.
              </p>
              <InformDetailsForm listingId={chosen.id} initial={informInitial(a?.inform_details, a?.contact_email ?? null, a?.contact_phone ?? null)} />
            </li>
          )}
        </ol>

        <aside className={`${CARD} h-fit space-y-3`} aria-labelledby="how-selling-works">
          <h2 id="how-selling-works" className="font-subhead text-base font-bold text-brand-black">
            How Selling Works
          </h2>
          <ul className="list-disc space-y-2 pl-5 font-body text-sm text-charcoal">
            <li>Shoppers buy from many shops in one cart on The BLACQList.</li>
            <li>The BLACQList keeps 8% of your items plus shipping. Stripe&rsquo;s card fee is shared by the shops in the order.</li>
            <li>Stripe pays your bank weekly, on Mondays.</li>
            <li>You pack and ship your own orders.</li>
            <li>We look at your first {FIRST_REVIEW_COUNT} products before they go live.</li>
          </ul>
        </aside>
      </div>
    </div>
  )
}
