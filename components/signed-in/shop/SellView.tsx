import Link from 'next/link'
import { Check, ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'

import { FOCUS_RING } from '@/components/account/refresh/look'
import { AgreementText } from '@/components/marketplace/sell/AgreementText'
import type { InformInitial } from '@/components/marketplace/sell/SellerStepForms'
import { FormSection } from '@/components/signed-in/kit/FormSection'
import { Notice } from '@/components/signed-in/kit/Notice'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill } from '@/components/signed-in/kit/StatusPill'
import { Tag } from '@/components/signed-in/kit/Tag'
import { PAGE } from '@/components/signed-in/member/look'
import { BLOCK, BLOCK_TITLE } from '@/components/signed-in/owner/OwnerHome'
import { PageChips } from '@/components/signed-in/shop/PageChips'
import {
  AgreementForm,
  InformForm,
  ReturnStepForm,
  SeePayoutsForm,
  ShippingStepForm,
  StartPayoutsForm,
} from '@/components/signed-in/shop/SellForms'
import { SetupProgress } from '@/components/signed-in/shop/SetupProgress'
import { BTN_PRIMARY, TEXT_LINK } from '@/components/signed-in/shop/buttons'
import { INFORM_STATUS_LABELS, type InformStatus } from '@/lib/marketplace/inform'
import { formatNoticeDate } from '@/lib/marketplace/moderation'
import {
  SELLER_AGREEMENT_MARKDOWN,
  SELLER_AGREEMENT_VERSION,
} from '@/lib/marketplace/sellerAgreementText'
import {
  FIRST_REVIEW_COUNT,
  type ReturnPolicy,
  type SetupStep,
  type StatusCard,
} from '@/lib/marketplace/sellerSetup'

/**
 * Ticket 430: Sell in the Shop in the new look. The five steps, their order
 * and what opens are the page's; here they are drawn with the kit. Only the
 * step to do now is open, as today.
 */

export interface SellStep {
  step: SetupStep
  title: string
  summary: string | null
}

/** The one status message over the steps. Red outline only when sales stopped. */
export function sellStatusWords(card: NonNullable<StatusCard>): {
  title: string
  body: string | null
  problem: boolean
} {
  switch (card.kind) {
    case 'payouts_paused':
      return {
        title: `Payouts Paused: Stripe Needs ${card.needs[0]}`,
        body: `${
          card.needs.length > 1 ? `Stripe also needs ${card.needs.slice(1).join(', ')}. ` : ''
        }Your products are out of the Shop until this is done. Use Continue With Stripe below.`,
        problem: true,
      }
    case 'payouts_checking':
      return {
        title: 'Stripe Is Checking Your Details',
        body: 'This usually takes a few minutes. We email you when payouts are on.',
        problem: false,
      }
    case 'disconnected':
      return {
        title: 'Your Stripe Account Was Disconnected',
        body: 'Your products are out of the Shop. Contact us to connect it again.',
        problem: true,
      }
    case 'agreement_update':
      return {
        title: 'Accept the Updated Seller Agreement to Get Paid',
        body: 'We updated the Seller Agreement. Your products stay in the Shop, and your payouts wait until you accept the new version below.',
        problem: false,
      }
    case 'inform_needed':
      return {
        title: INFORM_STATUS_LABELS[card.status],
        body:
          card.status === 'suspended'
            ? 'Your sales in the Shop are paused until you add your seller details below. This is not a strike.'
            : `The law asks shops with 200 sales in a year for a few details. Please add them by ${
                card.dueAt ? formatNoticeDate(card.dueAt) : 'the date in our email'
              }.`,
        problem: card.status === 'suspended',
      }
    case 'in_review':
      return {
        title: `In Review: Your First ${FIRST_REVIEW_COUNT} Products`,
        body: `We look at a new shop’s first ${FIRST_REVIEW_COUNT} products before they go live. ${card.approved} of ${FIRST_REVIEW_COUNT} approved so far.`,
        problem: false,
      }
    case 'selling':
      return { title: 'You’re Selling in the Shop', body: null, problem: false }
  }
}

function StepPill({ state }: { state: SetupStep['state'] }) {
  if (state === 'done') return <StatusPill status="done" label="Done" kind="done" />
  if (state === 'waiting') return <StatusPill status="waiting" label="With Stripe" kind="waiting" />
  if (state === 'next') return <Tag>Next</Tag>
  return null
}

export function SellView({
  chosen,
  pages,
  steps,
  card,
  welcomeBack,
  acceptedAt,
  stripeStarted,
  disconnected,
  returnPolicy,
  inform,
}: {
  chosen: { id: string; name: string }
  pages: { id: string; name: string }[]
  steps: SellStep[]
  card: StatusCard
  welcomeBack: boolean
  acceptedAt: string | null
  stripeStarted: boolean
  disconnected: boolean
  returnPolicy: ReturnPolicy | null
  /** Null while the law doesn't ask this shop for them. */
  inform: { status: InformStatus; initial: InformInitial } | null
}) {
  const id = chosen.id
  const done = steps.filter((s) => s.step.state === 'done').length
  const words = card ? sellStatusWords(card) : null

  function body(step: SetupStep): ReactNode {
    const text = 'font-body text-base text-charcoal'
    switch (step.key) {
      case 'agreement':
        return step.state === 'done' ? (
          <p className={text}>
            {acceptedAt ? `Accepted ${formatNoticeDate(new Date(acceptedAt))}.` : 'Accepted.'}
          </p>
        ) : (
          <>
            <div data-testid="sell-agreement-draft">
              <Notice title="Test Mode Draft">
                Our lawyer is still reviewing this text. You will be asked to accept the final
                version before real sales start.
              </Notice>
            </div>
            <AgreementText markdown={SELLER_AGREEMENT_MARKDOWN} />
            <AgreementForm listingId={id} version={SELLER_AGREEMENT_VERSION} />
          </>
        )
      case 'payouts':
        if (step.state === 'done')
          return (
            <>
              <p className={text}>Stripe pays your bank weekly, on Mondays.</p>
              <SeePayoutsForm listingId={id} />
            </>
          )
        if (step.state === 'todo') return <p className={text}>Accept the Seller Agreement first.</p>
        return (
          <>
            <p className={text}>
              Stripe checks who you are and holds your bank and tax details. The BLACQList never
              sees your bank number.
            </p>
            {!disconnected && <StartPayoutsForm listingId={id} again={stripeStarted} />}
          </>
        )
      case 'shipping':
        return step.state === 'done' ? (
          <Link href={`/dashboard/shop/settings?listing=${id}#shipping`} className={TEXT_LINK}>
            Change Shipping in Shop Settings
          </Link>
        ) : (
          <>
            <p className={text}>
              You ship your own orders, and you can add more profiles when you add a product.
            </p>
            <ShippingStepForm listingId={id} />
          </>
        )
      case 'returns':
        return (
          <>
            <p className={text}>
              Shoppers see this on each product. Damaged or wrong items are always yours to fix.
            </p>
            <ReturnStepForm listingId={id} current={returnPolicy} />
          </>
        )
      case 'product':
        return step.state === 'done' ? (
          <Link href="/dashboard/products" className={TEXT_LINK}>
            See Your Products
          </Link>
        ) : (
          <div>
            <Link href={`/dashboard/products/new?listing=${id}`} className={BTN_PRIMARY}>
              Add Your First Product
            </Link>
          </div>
        )
    }
  }

  return (
    <div className={PAGE} data-testid="sell-page">
      <PageHeader eyebrow="My Business" title="Sell in the Shop" sub={chosen.name} />
      <PageChips
        pages={pages}
        currentId={id}
        hrefFor={(p) => `/dashboard/sell?listing=${p}`}
        testId="sell-page-chooser"
      />
      {welcomeBack && (
        <div role="status">
          <Notice>Welcome Back. Stripe saved what you added.</Notice>
        </div>
      )}
      {card && words && (
        <div role="status" data-sell-status={card.kind}>
          <Notice title={words.title} tone={words.problem ? 'problem' : 'note'}>
            {words.body}
          </Notice>
        </div>
      )}

      <div className="grid gap-3">
        <p className="font-subhead text-base font-semibold text-ink" data-testid="sell-progress">
          {done} of {steps.length} Done
        </p>
        <SetupProgress label="Shop Setup" done={done} total={steps.length} />
      </div>

      <ol className="m-0 grid list-none gap-4 p-0">
        {steps.map(({ step, title, summary }, i) => (
          <li
            key={step.key}
            className="rounded-2xl border border-[#E7E6EB] bg-white"
            data-sell-step={step.key}
            data-sell-state={step.state}
          >
            {/* Keyed by state, so a step the seller opened folds again once it is done. */}
            <details
              key={step.state}
              open={step.state === 'next' || step.state === 'waiting'}
              className="group"
            >
              <summary
                className={`flex min-h-16 cursor-pointer list-none items-center gap-3 rounded-2xl px-5 py-3 hover:bg-[#F4F4F7] md:px-6 [&::-webkit-details-marker]:hidden ${FOCUS_RING}`}
                data-testid={`sell-step-toggle-${step.key}`}
              >
                <span
                  className={`grid size-7 shrink-0 place-items-center rounded-full font-subhead text-sm font-semibold ${
                    step.state === 'done'
                      ? 'bg-ink text-white'
                      : 'border border-[#85838A] bg-white text-ink'
                  }`}
                  aria-hidden="true"
                >
                  {step.state === 'done' ? <Check className="size-4" /> : i + 1}
                </span>
                <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="min-w-0 flex-[1_1_180px]">
                    <h2 className={BLOCK_TITLE}>
                      <span className="sr-only">{i + 1}. </span>
                      {title}
                    </h2>
                    {summary && (
                      <span className="block font-body text-sm text-charcoal">{summary}</span>
                    )}
                  </span>
                  <StepPill state={step.state} />
                </span>
                <ChevronDown
                  className="size-5 shrink-0 text-charcoal transition-transform group-open:rotate-180 motion-reduce:transition-none"
                  aria-hidden="true"
                />
              </summary>
              <div className="grid gap-4 px-5 pb-5 pt-2 md:px-6 md:pb-6">{body(step)}</div>
            </details>
          </li>
        ))}
        {inform && (
          <li data-sell-step="inform" data-inform-status={inform.status}>
            <FormSection
              id="sell-inform"
              title="Seller Details"
              sub="A US law, the INFORM Consumers Act, asks shops with 200 or more sales and $5,000 in a year for these details, checked again once a year. Stripe already holds your bank and tax details."
            >
              <div>
                <Tag>{INFORM_STATUS_LABELS[inform.status]}</Tag>
              </div>
              <InformForm listingId={id} initial={inform.initial} />
            </FormSection>
          </li>
        )}
      </ol>

      <section className={BLOCK} aria-labelledby="how-selling-works">
        <h2 id="how-selling-works" className={BLOCK_TITLE}>
          How Selling Works
        </h2>
        <ul className="mt-3 grid list-disc gap-2 pl-5 font-body text-base text-charcoal">
          <li>Shoppers buy from many shops in one cart on The BLACQList.</li>
          <li>
            The BLACQList keeps 8% of your items plus shipping. Stripe&rsquo;s card fee is shared by
            the shops in the order.
          </li>
          <li>Stripe pays your bank weekly, on Mondays.</li>
          <li>You pack and ship your own orders.</li>
          <li>We look at your first {FIRST_REVIEW_COUNT} products before they go live.</li>
        </ul>
      </section>
    </div>
  )
}
