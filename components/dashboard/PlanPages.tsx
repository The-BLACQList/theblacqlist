'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { setPlanPagesAction } from '@/lib/actions/billing/planPages'
import { getPlanMeta, type PlanSlug } from '@/lib/stripe/plans'
import { coverageLabel } from '@/components/dashboard/PlanStrip'
import { BTN_SECONDARY } from '@/components/signed-in/member/look'

// Ticket 238: Pages on Your Plan. A plan belongs to the owner and covers up to
// Starter 1 / Growth 2 / Premium 3 of their pages; the owner picks which. Every
// change goes through setPlanPagesAction, which the database checks again.
// Founder 2026-11-21: say nothing about what happens to pages off the plan.

export interface PlanPageRow {
  id: string
  name: string
  covered: boolean
}

type Change = { add?: string[]; remove?: string[] }
// Ticket 422: per-row actions are Secondary (rule 11) on the kit.
const FRESH_BUTTON = `${BTN_SECONDARY} disabled:cursor-not-allowed disabled:opacity-60`

export function PlanPages({
  tier,
  cap,
  pages,
}: {
  tier: PlanSlug
  cap: number
  pages: PlanPageRow[]
}) {
  const primary = FRESH_BUTTON
  const secondary = FRESH_BUTTON
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const covered = pages.filter((p) => p.covered)
  const count = covered.length
  const onlyCovered = count === 1 ? covered[0] : undefined
  const planName = getPlanMeta(tier).name

  function run(change: Change) {
    setError(null)
    startTransition(async () => {
      const result = await setPlanPagesAction(change)
      if (result.ok) {
        setConfirming(null)
        router.refresh()
      } else {
        setError(result.error)
      }
    })
  }

  /** Taking a page off the plan (or moving the plan) asks once before it happens. */
  function confirmFirst(pageId: string, change: Change) {
    if (confirming === pageId) run(change)
    else {
      setError(null)
      setConfirming(pageId)
    }
  }

  return (
    <section
      id="plan-pages"
      aria-labelledby="plan-pages-heading"
      className="scroll-mt-24 rounded-2xl border border-[#E7E6EB] bg-white p-5 md:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="plan-pages-heading"
          className="font-headline text-[20px] font-medium leading-[1.25] text-ink"
        >
          Pages on Your Plan
        </h2>
        <p
          data-plan-coverage
          className="font-subhead text-sm font-semibold text-ink"
        >
          {coverageLabel({ count, cap })}
        </p>
      </div>
      <p className="mt-1 max-w-lg font-body text-base text-charcoal">
        Your {planName} Plan covers {cap === 1 ? '1 page' : `up to ${cap} pages`}. Choose which.
      </p>

      <ul className="mt-4 divide-y divide-[#E7E6EB]">
        {pages.map((page) => {
          const isConfirming = confirming === page.id
          let action: React.ReactNode = null
          if (page.covered) {
            if (count > 1) {
              action = (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => confirmFirst(page.id, { remove: [page.id] })}
                  className={secondary}
                >
                  {isConfirming ? 'Confirm Remove' : 'Remove'}
                </button>
              )
            }
          } else if (count < cap) {
            action = (
              <button
                type="button"
                disabled={isPending}
                onClick={() => run({ add: [page.id] })}
                className={primary}
              >
                Add to Plan
              </button>
            )
          } else if (cap === 1 && onlyCovered) {
            action = (
              <button
                type="button"
                disabled={isPending}
                onClick={() => confirmFirst(page.id, { add: [page.id], remove: [onlyCovered.id] })}
                className={secondary}
              >
                {isConfirming ? 'Confirm Move' : 'Move Plan Here'}
              </button>
            )
          }

          return (
            <li
              key={page.id}
              data-plan-page={page.id}
              data-covered={page.covered ? 'true' : undefined}
              className="flex flex-wrap items-center gap-3 py-3"
            >
              <div className="min-w-0 flex-[1_1_12rem]">
                <p
                  className="font-subhead text-base font-semibold text-ink"
                >
                  {page.name}
                </p>
                {page.covered && (
                  <span
                    className="mt-1 inline-flex h-7 items-center rounded-full bg-[#ECEBEF] px-3 font-subhead text-sm font-semibold text-ink"
                  >
                    On Your Plan
                  </span>
                )}
                {isConfirming && (
                  <p className="mt-1 font-body text-base text-charcoal">
                    {page.covered
                      ? `${page.name} loses ${planName} features.`
                      : `${onlyCovered?.name ?? 'Your other page'} loses ${planName} features.`}
                  </p>
                )}
              </div>
              {action && (
                <div className="flex shrink-0 items-center gap-2">
                  {action}
                  {isConfirming && (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => setConfirming(null)}
                      className="inline-flex min-h-11 items-center px-2 font-subhead text-base font-semibold text-amber underline underline-offset-4 hover:text-ink"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>

      {count >= cap && cap > 1 && pages.some((p) => !p.covered) && (
        <p className="mt-2 font-body text-base text-charcoal">
          To add another page, remove one first.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 font-body text-base text-[#9E2A2A]">
          {error}
        </p>
      )}
    </section>
  )
}
