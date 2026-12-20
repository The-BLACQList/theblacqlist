import 'server-only'

import { reminderSaturday } from '@/lib/account/saturday'
import { loadPlannerPlaces, parsePlanRow } from '@/lib/account/saturdayData'
import { clock, restore, retime, routeUrl, travelLabel, type TimedStop } from '@/lib/account/saturdayPlanner'
import type { sendEmail } from '@/lib/email/resend'
import { SaturdayPlanEmail, saturdayPlanSubject, type SaturdayEmailStop } from '@/lib/email/templates/habit-alerts'
import { habitFooter, habitLink } from '@/lib/notify/footer'
import type { ClaimResult } from '@/lib/notify/send'
import { claimSend } from '@/lib/notify/send'
import { listUnsubscribeHeaders } from '@/lib/notify/token'
import type { createServiceClient } from '@/lib/supabase/server'

// =============================================================================
// Ticket 414: the Friday reminder for a Saturday plan. One email, Friday from
// 6 PM in the member's zone, listing the day as planned (times, travel,
// hours) with Open My Plan and the route. Only when:
//   * their Your Saturday Plan switch is on (off until they turn it on),
//   * they planned that Saturday (a Not This Week row sends nothing),
//   * at least one of its places is still listed,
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

/** Where Open My Plan goes. */
export const PLAN_PATH = '/account/saturday'

/** The email's rows from the timed day. */
export function emailStops(timed: readonly TimedStop[]): SaturdayEmailStop[] {
  return timed.map((t) => ({
    time: clock(t.starts),
    name: t.place.name,
    travel: t.travel ? travelLabel(t.travel) : null,
    hours: t.hoursLine,
  }))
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
    const due = new Map<string, { saturday: string; timezone: string | null }>()
    for (const p of (prefData ?? []) as unknown as { user_id: string; timezone: string | null }[]) {
      const saturday = reminderSaturday(now, p.timezone)
      if (saturday) due.set(p.user_id, { saturday, timezone: p.timezone })
    }
    if (due.size === 0) return result

    const { data: planData, error: planError } = await service
      .from('saturday_plans' as never)
      .select('user_id, saturday, status, start_time, travel_mode, stops')
      .in('user_id', [...due.keys()])
      .in('saturday', [...new Set([...due.values()].map((d) => d.saturday))])
      .eq('status', 'planned')
    if (planError) return { ...result, skipped: 'read_failed' }
    const plans = ((planData ?? []) as unknown as { user_id: string; saturday: string }[]).filter(
      (r) => due.get(r.user_id)?.saturday === r.saturday
    )
    if (plans.length === 0) return result

    for (const plan of plans) {
      if (result.sent >= deps.budget) break
      const row = parsePlanRow(plan)
      if (!row || row.status !== 'planned' || row.stops.length === 0) continue
      // The day as the planner shows it: listed places only, that Saturday's hours.
      const places = await loadPlannerPlaces(service, row.stops.map((s) => s.id), {
        saturday: plan.saturday,
        timezone: due.get(plan.user_id)?.timezone ?? null,
      })
      const opts = { start: row.start, mode: row.mode }
      const timed = retime(restore(row.stops, places, opts), places, opts)
      if (timed.length === 0) continue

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
      await deps.send({
        to: address,
        subject: saturdayPlanSubject(timed[0]!.place.name, timed.length),
        react: (
          <SaturdayPlanEmail
            stops={emailStops(timed)}
            planUrl={habitLink(PLAN_PATH, SATURDAY_KIND)}
            routeUrl={routeUrl(timed.map((t) => t.place), row.mode)}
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
