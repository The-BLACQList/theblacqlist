import 'server-only'

import { reminderSaturday, saturdayHours, hoursLabel } from '@/lib/account/saturday'
import type { sendEmail } from '@/lib/email/resend'
import { SaturdayPlanEmail, saturdayPlanSubject } from '@/lib/email/templates/habit-alerts'
import { parseWeeklyHours } from '@/lib/listings/hours'
import { HOURS_OVERRIDE_COLUMNS, toHoursOverrides } from '@/lib/listings/hoursOverrides'
import { buildEntityUrl } from '@/lib/listings/url'
import { habitFooter, habitLink } from '@/lib/notify/footer'
import type { ClaimResult } from '@/lib/notify/send'
import { claimSend } from '@/lib/notify/send'
import { listUnsubscribeHeaders } from '@/lib/notify/token'
import type { createServiceClient } from '@/lib/supabase/server'

// =============================================================================
// Ticket 414: the Friday reminder for a Saturday plan. One email, Friday from
// 6 PM in the member's zone, only when:
//   * their Your Saturday Plan switch is on (off until they turn it on),
//   * they added a place to that Saturday (a Not This Week row sends nothing),
//   * the place is still published,
//   * claimSend says yes: FEATURE_HABITS on, a working unsubscribe link, and
//     under the 2-a-week alert cap, which this reminder counts toward.
// The ref "saturday:<date>" holds it to once; the 7 PM and 8 PM runs only
// catch a missed 6 PM run. GATE-COMMS: the copy waits for the founder.
// =============================================================================

type Service = ReturnType<typeof createServiceClient>

export const SATURDAY_KIND = 'saturday_plan' as const
const MAX_REMINDERS = 2000

export interface SaturdayPassResult {
  /** Members who got their reminder this run: the run sends them nothing else. */
  sentTo: Set<string>
  sent: number
  held: Partial<Record<ClaimResult, number>>
  noEmail: number
  /** Set when the pass couldn't read (a missing column on a database without 414, say). */
  skipped?: 'read_failed'
}

interface PlanRow {
  user_id: string
  saturday: string
  listing_id: string | null
  listings: {
    name: string
    slug: string
    entity_type: string
    status: string
    deleted_at: string | null
    cities: { slug: string } | null
    listing_details_business: { hours: unknown } | { hours: unknown }[] | null
  } | null
}

export const saturdayRef = (saturday: string) => `saturday:${saturday}`

/** The Friday pass. Never throws: a failure here must not stop the run's other alerts. */
export async function runSaturdayReminders(
  service: Service,
  now: Date,
  deps: { send: typeof sendEmail; emailOf: (service: Service, userId: string) => Promise<string | null>; budget: number }
): Promise<SaturdayPassResult> {
  const result: SaturdayPassResult = { sentTo: new Set(), sent: 0, held: {}, noEmail: 0 }
  try {
    const { data: prefData, error: prefError } = await service
      .from('notification_prefs')
      .select('user_id, timezone' as never)
      .eq('saturday_plan' as never, true as never)
      .limit(MAX_REMINDERS)
    if (prefError) return { ...result, skipped: 'read_failed' }

    // Only members for whom it is Friday, 6 to 9 PM, now.
    const due = new Map<string, string>()
    for (const p of (prefData ?? []) as unknown as { user_id: string; timezone: string | null }[]) {
      const saturday = reminderSaturday(now, p.timezone)
      if (saturday) due.set(p.user_id, saturday)
    }
    if (due.size === 0) return result

    const { data: planData, error: planError } = await service
      .from('saturday_plans' as never)
      .select(
        'user_id, saturday, listing_id, listings(name, slug, entity_type, status, deleted_at, cities!listings_city_id_fkey(slug), listing_details_business(hours))'
      )
      .in('user_id', [...due.keys()])
      .in('saturday', [...new Set(due.values())])
      .eq('status', 'planned')
    if (planError) return { ...result, skipped: 'read_failed' }
    const plans = ((planData ?? []) as unknown as PlanRow[]).filter(
      (r) => due.get(r.user_id) === r.saturday && r.listings && r.listings.status === 'published' && !r.listings.deleted_at
    )
    if (plans.length === 0) return result

    // That Saturday's holiday or one-off hours, where the owner set them.
    const overrides = new Map<string, ReturnType<typeof toHoursOverrides>[number]>()
    const { data: overrideData } = await service
      .from('listing_hours_overrides')
      .select(`listing_id, ${HOURS_OVERRIDE_COLUMNS}` as never)
      .in('listing_id', [...new Set(plans.map((p) => p.listing_id!))])
      .in('date', [...new Set(plans.map((p) => p.saturday))])
    for (const o of (overrideData ?? []) as unknown as { listing_id: string; date: string }[]) {
      const parsed = toHoursOverrides([o])[0]
      if (parsed) overrides.set(`${o.listing_id}:${o.date}`, parsed)
    }

    for (const plan of plans) {
      if (result.sent >= deps.budget) break
      const listing = plan.listings!
      const footer = habitFooter(plan.user_id, SATURDAY_KIND)
      if (!footer) continue
      const address = await deps.emailOf(service, plan.user_id).catch(() => null)
      if (!address) {
        result.noEmail++
        continue
      }
      const claim = await claimSend(service, { userId: plan.user_id, kind: SATURDAY_KIND, ref: saturdayRef(plan.saturday), now })
      if (claim !== 'claimed') {
        result.held[claim] = (result.held[claim] ?? 0) + 1
        continue
      }
      const details = listing.listing_details_business
      const day = saturdayHours(
        parseWeeklyHours((Array.isArray(details) ? details[0]?.hours : details?.hours) ?? null),
        overrides.get(`${plan.listing_id}:${plan.saturday}`) ?? null
      )
      const href = buildEntityUrl(listing.entity_type, listing.cities?.slug, listing.slug)
      await deps.send({
        to: address,
        subject: saturdayPlanSubject(listing.name),
        react: (
          <SaturdayPlanEmail
            placeName={listing.name}
            hours={day ? hoursLabel(day) : null}
            buttonUrl={habitLink(href, SATURDAY_KIND)}
            footer={footer}
          />
        ),
        headers: listUnsubscribeHeaders(plan.user_id, SATURDAY_KIND),
      })
      result.sent++
      result.sentTo.add(plan.user_id)
    }
    return result
  } catch {
    return { ...result, skipped: 'read_failed' }
  }
}
