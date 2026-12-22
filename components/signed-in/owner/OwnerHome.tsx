import Link from 'next/link'
import type { ReactNode } from 'react'
import { ChevronRight, ExternalLink, Lock, Pencil, Sparkles } from 'lucide-react'

import { FOCUS_RING } from '@/components/account/refresh/look'
import { ManageSubscriptionButton } from '@/app/dashboard/upgrade/ManageSubscriptionButton'
import { DUE_HINT, FREE_HINT, coverageLabel } from '@/components/dashboard/PlanStrip'
import { Disclosure } from '@/components/signed-in/kit/Disclosure'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill } from '@/components/signed-in/kit/StatusPill'
import { Tag } from '@/components/signed-in/kit/Tag'
import { BTN_PRIMARY, BTN_SECONDARY, TEXT_LINK } from '@/components/signed-in/member/look'
import { formatCount, sparkPoints, statusLabel } from '@/lib/dashboard/home'
import type { ChecklistItem, NeedsYouItem } from '@/lib/dashboard/home'
import type { OneThing } from '@/lib/dashboard/oneThing'
import type { HomeSnapshot } from '@/lib/dashboard/homeData'
import type { OwnerPlan } from '@/lib/services/billing/ownerPlan'
import { getPlanMeta } from '@/lib/stripe/plans'

/**
 * Ticket 422 (Signed-In Refresh): Business Home on the kit. Shown only while
 * FEATURE_SIGNED_IN_REFRESH is on; app/dashboard/page.tsx keeps today's blocks
 * otherwise, so these are the new look itself, with no look-new: prefix.
 *
 * Light header, no dark band and no gold on light. Every block keeps its
 * test ids and words. One Primary per area (rule 11): the header's, the next
 * step's and Update Card when a payment failed; the rest are Secondary.
 */

const PLAN_SLUGS = ['free', 'starter', 'growth', 'premium'] as const

/** A home block: white, the Line border, 16px corners. */
export const BLOCK = 'rounded-2xl border border-[#E7E6EB] bg-white p-5 md:p-6'
/** The kit's card title (Card, new look). */
export const BLOCK_TITLE = 'font-headline text-[20px] font-medium leading-[1.25] text-ink'

export function OwnerHomeHeader({
  pageId,
  name,
  status,
  tier,
  publicUrl,
}: {
  pageId: string
  name: string
  status: string | null
  tier: string | null
  publicUrl: string | null
}) {
  const plan = PLAN_SLUGS.find((s) => s === tier) ?? 'free'
  const live = status === 'published'
  const view = publicUrl && live
  return (
    <div className="grid gap-4">
      <PageHeader
        eyebrow="Your Business"
        title={name}
        actions={
          <>
            {view && (
              <Link href={publicUrl} target="_blank" rel="noopener noreferrer" className={BTN_PRIMARY}>
                View Live Page <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
              </Link>
            )}
            <Link href={`/dashboard/pages/${pageId}/edit`} className={view ? BTN_SECONDARY : BTN_PRIMARY}>
              <Pencil className="size-4 shrink-0" aria-hidden="true" /> Edit Page
            </Link>
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <span data-testid="home-status" className="inline-flex">
          <StatusPill status={status ?? 'draft'} label={statusLabel(status)} />
        </span>
        <Tag>{getPlanMeta(plan).name} Plan</Tag>
      </div>
    </div>
  )
}

export function OwnerNeedsYou({ items, oneThing }: { items: NeedsYouItem[]; oneThing?: OneThing | null }) {
  return (
    <section
      aria-labelledby="needs-you-heading"
      data-testid="home-needs-you"
      className="overflow-hidden rounded-2xl border border-[#E7E6EB] bg-white"
    >
      <h2 id="needs-you-heading" className={`border-b border-[#E7E6EB] px-5 py-4 md:px-6 ${BLOCK_TITLE}`}>
        Needs You
      </h2>
      {oneThing && (
        <Link
          href={oneThing.href}
          data-testid="one-thing-today"
          data-kind={oneThing.key}
          className={`group flex min-h-16 items-center gap-4 border-b border-[#E7E6EB] bg-[#F4F4F7] px-5 py-3 md:px-6 ${FOCUS_RING}`}
        >
          <span className="min-w-0 flex-1">
            <span className="block font-subhead text-[13px] font-semibold uppercase tracking-[0.08em] text-charcoal">
              One Thing Today
            </span>
            <span className="block font-subhead text-base font-semibold text-ink underline-offset-4 group-hover:underline">
              {oneThing.label}
            </span>
            <span className="block font-subhead text-sm text-charcoal">{oneThing.detail}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-ink" aria-hidden="true" />
        </Link>
      )}
      {items.length === 0 ? (
        <div className="px-5 py-5 md:px-6">
          <p className="font-subhead text-base font-semibold text-ink">Nothing Is Waiting</p>
          <p className="mt-1 font-body text-base text-charcoal">
            No messages, reviews or receipts are waiting on you.
          </p>
        </div>
      ) : (
        <ul className="m-0 list-none divide-y divide-[#E7E6EB] p-0">
          {items.map((item) => (
            <li key={item.key}>
              <Link
                href={item.href}
                data-testid={`needs-you-${item.key}`}
                className={`group flex min-h-16 items-center gap-4 px-5 py-3 md:px-6 hover:bg-[#F4F4F7] ${FOCUS_RING}`}
              >
                {item.count !== undefined && (
                  <span className="inline-flex h-9 min-w-9 shrink-0 items-center justify-center rounded-full bg-[#ECEBEF] px-2 font-subhead text-base font-semibold text-ink tabular-nums">
                    {item.count > 99 ? '99+' : item.count}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block font-subhead text-base font-semibold text-ink underline-offset-4 group-hover:underline">
                    {item.label}
                  </span>
                  <span className="block font-subhead text-sm text-charcoal">{item.detail}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-ink" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Spark({ values }: { values: number[] }) {
  const points = sparkPoints(values)
  if (!points) return <p className="mt-3 font-subhead text-sm text-charcoal">No Daily Trend Yet</p>
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true" className="mt-3 h-8 w-full text-ink">
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

function Tile({ label, value, values }: { label: string; value: number; values: number[] }) {
  return (
    <div className="min-w-0 rounded-xl border border-[#E7E6EB] bg-white p-3 sm:p-4">
      <p className="font-subhead text-sm text-charcoal">{label}</p>
      <p className="mt-1 font-headline text-[24px] font-medium leading-[1.1] text-ink tabular-nums sm:text-[30px]">
        {formatCount(value)}
      </p>
      <Spark values={values} />
    </div>
  )
}

export function OwnerSnapshot({ snapshot, insightsHref }: { snapshot: HomeSnapshot; insightsHref: string }) {
  return (
    <section aria-labelledby="snapshot-heading" data-testid="home-snapshot" className={BLOCK}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4">
        <h2 id="snapshot-heading" className={BLOCK_TITLE}>
          Last 30 Days
        </h2>
        <Link href={insightsHref} className={TEXT_LINK}>
          Open Insights
        </Link>
      </div>
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Tile label="Views" value={snapshot.views} values={snapshot.series.views} />
        <Tile label="Taps" value={snapshot.taps} values={snapshot.series.taps} />
        <Tile label="Saves" value={snapshot.saves} values={snapshot.series.saves} />
      </div>
      <p className="mt-3 font-subhead text-sm text-charcoal">
        Taps are calls, website visits, directions and storefront clicks.
      </p>
    </section>
  )
}

const SAMPLE_BARS = [30, 45, 38, 60, 52, 70, 64, 80, 72, 90]

/** Free pages: the shape of the snapshot with no figures in it. Nothing is read. */
export function OwnerLockedSnapshot() {
  return (
    <section aria-labelledby="snapshot-locked-heading" data-testid="home-snapshot-locked" className={BLOCK}>
      <div className="grid gap-5 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="grid justify-items-start gap-2">
          <Tag>
            <Lock className="mr-1.5 size-3.5 shrink-0" aria-hidden="true" /> Starter and Up
          </Tag>
          <h2 id="snapshot-locked-heading" className={BLOCK_TITLE}>
            See Who Finds Your Page
          </h2>
          <p className="max-w-[52ch] font-body text-base text-charcoal">
            Views, taps and saves for your last 30 days, with a daily trend, right here on Home.
          </p>
          <Link href="/dashboard/upgrade" className={`mt-2 ${BTN_SECONDARY}`}>
            See Plans
          </Link>
        </div>
        <div aria-hidden="true" className="flex h-24 items-end gap-1.5 sm:w-56">
          {SAMPLE_BARS.map((h, i) => (
            <span key={i} className="flex-1 rounded-t bg-[#DDDCE2]" style={{ height: `${h}%` }} />
          ))}
        </div>
      </div>
    </section>
  )
}

/** The page checklist: an ink bar on the Track with an Edge outline (rule 23), Done or Missing in words (rule 29). */
export function OwnerFinish({ pageId, items }: { pageId: string; items: ChecklistItem[] }) {
  const done = items.filter((i) => i.done).length
  const next = items.find((i) => !i.done)
  if (!next) return null
  const pct = Math.round((done / items.length) * 100)
  return (
    <section aria-labelledby="finish-heading" data-testid="home-finish" className={BLOCK}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id="finish-heading" className={BLOCK_TITLE}>
          Finish Your Page
        </h2>
        <p className="font-subhead text-sm text-charcoal">
          {done} of {items.length} Done
        </p>
      </div>
      <div
        role="progressbar"
        aria-label="Page progress"
        aria-valuemin={0}
        aria-valuemax={items.length}
        aria-valuenow={done}
        className="mt-3 h-2.5 overflow-hidden rounded-full border border-[#85838A] bg-[#DDDCE2]"
      >
        <div className="h-full rounded-full bg-ink" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="font-body text-base text-charcoal">
          Next: <span className="font-semibold text-ink">{next.label}</span>
        </p>
        <Link href={`/dashboard/pages/${pageId}/edit${next.anchor}`} className={BTN_PRIMARY}>
          {next.label} <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
        </Link>
      </div>
      <div className="mt-3 border-t border-[#E7E6EB] pt-1">
        <Disclosure label="See All Steps">
          <ul className="m-0 grid list-none gap-2 p-0">
            {items.map((item) => (
              <li key={item.key} className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-body text-base text-ink">{item.label}</span>
                {item.done ? (
                  <StatusPill status="done" label="Done" kind="done" />
                ) : (
                  <StatusPill status="missing" label="Missing" kind="plain" />
                )}
              </li>
            ))}
          </ul>
        </Disclosure>
      </div>
    </section>
  )
}

export function OwnerWriteWithAi({
  listingId,
  listingName,
  quota,
}: {
  listingId: string
  listingName: string
  quota: number | null
}) {
  return (
    <section aria-labelledby="write-ai-heading" className={`flex flex-wrap items-center gap-4 ${BLOCK}`}>
      <div className="flex min-w-0 flex-[1_1_280px] items-start gap-3">
        <Sparkles className="mt-1 size-5 shrink-0 text-ink" aria-hidden="true" />
        <div className="min-w-0">
          <h2 id="write-ai-heading" className="font-subhead text-base font-semibold text-ink">
            Write with AI
          </h2>
          <p className="mt-1 font-body text-base text-charcoal">
            AI help with your about text, search title and summary, Instagram captions, review replies,
            and Happening now posts, written from your page.
            {quota !== null && ` Up to ${quota} times a month for this page.`}
          </p>
        </div>
      </div>
      <Link
        href={`/dashboard/pages/${listingId}/edit`}
        aria-label={`Open the Writer for ${listingName}`}
        className={BTN_SECONDARY}
      >
        Open the Writer
      </Link>
    </section>
  )
}

/** The plan strip (ticket 237) on the kit: the same words, Payment Due as a pill. */
export function OwnerPlanStrip({ plan }: { plan: OwnerPlan }) {
  const meta = getPlanMeta(plan.tier)
  const isFree = plan.tier === 'free'
  const due = plan.paymentDue && !isFree
  return (
    <section
      aria-labelledby="plan-strip-heading"
      data-plan={plan.tier}
      data-payment-due={due ? 'true' : undefined}
      className={`flex flex-wrap items-center gap-4 ${due ? 'rounded-2xl border-2 border-[#9E2A2A] bg-white p-5 md:p-6' : BLOCK}`}
    >
      <div className="min-w-0 flex-[1_1_280px]">
        <p className="font-subhead text-sm font-semibold text-charcoal">Your Plan</p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <h2 id="plan-strip-heading" className={BLOCK_TITLE}>
            {meta.name} Plan
          </h2>
          {due && <StatusPill status="payment_due" label="Payment Due" kind="no" />}
        </div>
        <p className="mt-1 font-body text-base text-charcoal">{due ? DUE_HINT : isFree ? FREE_HINT : meta.tagline}</p>
        {plan.coverage && (
          <Link href="/dashboard/upgrade#plan-pages" data-plan-coverage className={TEXT_LINK}>
            {coverageLabel(plan.coverage)}
          </Link>
        )}
      </div>
      <div className="shrink-0">
        {isFree ? (
          <Link href="/dashboard/upgrade" className={BTN_SECONDARY}>
            See Plans
          </Link>
        ) : plan.canManage ? (
          <ManageSubscriptionButton
            label={due ? 'Update Card' : 'Manage Subscription'}
            variant={due ? 'primary' : 'secondary'}
          />
        ) : (
          <Link href="/dashboard/upgrade" className={TEXT_LINK}>
            Compare Plans
          </Link>
        )}
      </div>
    </section>
  )
}

/** "You have 2 other pages", with All My Pages as a kit text link. */
export function OwnerOtherPages({ others }: { others: number }): ReactNode {
  return (
    <p className="font-body text-base text-charcoal" data-testid="home-other-pages">
      You have {others} other {others === 1 ? 'page' : 'pages'}. Switch pages from the menu, or see{' '}
      <Link href="/dashboard/pages" className={TEXT_LINK}>
        All My Pages
      </Link>
      .
    </p>
  )
}
