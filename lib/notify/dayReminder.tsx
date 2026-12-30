import 'server-only'

import { dayLabel, reminderDate, weekStartOf } from '@/lib/account/planDay'
import { loadPlannerPlaces, parsePlanRow } from '@/lib/account/dayPlanData'
import { busyLabel, clock, dayRoutes, legLine, restore, retime, timelineItems, type Busy, type PlannerPlace, type TimedStop } from '@/lib/account/dayPlanner'
import { cityOf, purposeOf, whereOf } from '@/lib/account/dayWords'
import type { sendEmail } from '@/lib/email/resend'
import { DayPlanEmail, dayPlanSubject, dayPlanText, type DayEmailItem } from '@/lib/email/templates/habit-alerts'
import { habitFooter, habitLink } from '@/lib/notify/footer'
import type { ClaimResult } from '@/lib/notify/send'
import { claimSend } from '@/lib/notify/send'
import { listUnsubscribeHeaders } from '@/lib/notify/token'
import type { createServiceClient } from '@/lib/supabase/server'

// =============================================================================
// Ticket 414: the reminder the evening before a planned day. One email, from
// 6 PM in the member's zone, listing the day as planned (times, travel, hours,
// Busy as "Busy" with no label) with Open My Plan and the route. Only when:
//   * their Remind Me switch is on (off until they turn it on),
//   * it is the first planned day of its week, Monday to Sunday (founder pick
//     4): a later plan that week sends nothing,
//   * at least one of its places is still listed,
//   * claimSend says yes: FEATURE_HABITS on, a working unsubscribe link, and
//     under the 2-a-week alert cap, which this reminder counts toward.
// It runs before the other capped alerts, so it outranks them; The Edit is
// its own weekly email and isn't capped. The ref "plan:<date>" holds it to
// once; the 7 PM and 8 PM runs only catch a missed 6 PM run.
// GATE-COMMS: the copy waits for the founder.
// =============================================================================

type Service = ReturnType<typeof createServiceClient>

export const DAY_PLAN_KIND = 'day_plan' as const
const MAX_REMINDERS = 2000

export interface DayPassResult {
  /** Members who got their reminder this run: the run sends them nothing else. */
  sentTo: Set<string>
  sent: number
  held: Partial<Record<ClaimResult, number>>
  noEmail: number
  /** Set when the pass couldn't read (a missing column on a database without 414, say). */
  skipped?: 'read_failed'
}

/** Where Open My Plan goes. */
export const planPath = (date: string) => `/account/plan?date=${date}`

export const planRef = (date: string) => `plan:${date}`

/** Ticket 503: "In Person · Atlanta, GA" or the city, never the street; null when the listing shows no address. */
function emailWhere(p: PlannerPlace, purpose: Parameters<typeof whereOf>[1]): string | null {
  const city = cityOf(p)
  const { lead } = whereOf(p, purpose)
  return city && lead ? `${lead} · ${city}` : city
}

/** The email's rows: the stops and Busy times in time order. */
export function emailItems(timed: readonly TimedStop[], busy: readonly Busy[]): DayEmailItem[] {
  return timelineItems(timed, busy).map((i) =>
    i.type === 'busy'
      ? { type: 'busy' as const, time: busyLabel(i.busy) }
      : {
          type: 'stop' as const,
          time: clock(i.stop.starts),
          purpose: purposeOf(i.stop.place, i.stop.starts),
          name: i.stop.place.name,
          where: emailWhere(i.stop.place, purposeOf(i.stop.place, i.stop.starts)),
          travel: legLine(i.stop),
          hours: i.stop.hoursLine,
          ...(i.stop.place.kind === 'care' ? { bookAhead: true as const } : {}),
        }
  )
}

/**
 * True when `date` is the member's first planned day of its week (Monday to
 * Sunday): no other plan of theirs falls earlier that week. `dates` is every
 * plan date of theirs read for that week.
 */
export function firstOfWeek(date: string, dates: readonly string[]): boolean {
  const from = weekStartOf(date)
  return !dates.some((d) => d >= from && d < date)
}

/** The evening-before pass. Never throws: a failure here must not stop the run's other alerts. */
export async function runDayReminders(
  service: Service,
  now: Date,
  deps: { send: typeof sendEmail; emailOf: (service: Service, userId: string) => Promise<string | null>; budget: number }
): Promise<DayPassResult> {
  const result: DayPassResult = { sentTo: new Set(), sent: 0, held: {}, noEmail: 0 }
  try {
    const { data: prefData, error: prefError } = await service
      .from('notification_prefs')
      .select('user_id, timezone')
      .eq('day_plan', true)
      .limit(MAX_REMINDERS)
    if (prefError) return { ...result, skipped: 'read_failed' }

    // Only members for whom it is 6 to 9 PM now; the reminder is for their tomorrow.
    const due = new Map<string, { date: string; timezone: string | null }>()
    for (const p of (prefData ?? []) as { user_id: string; timezone: string | null }[]) {
      const date = reminderDate(now, p.timezone)
      if (date) due.set(p.user_id, { date, timezone: p.timezone })
    }
    if (due.size === 0) return result

    // Their plans from the earliest Monday involved to the latest tomorrow:
    // tomorrow's plan to send, and the earlier ones that week that would make
    // it not the first.
    const dates = [...new Set([...due.values()].map((d) => d.date))].sort()
    const { data: planData, error: planError } = await service
      .from('day_plans' as never)
      .select('user_id, plan_date, start_time, end_time, busy, travel_mode, stops')
      .in('user_id', [...due.keys()])
      .gte('plan_date', weekStartOf(dates[0]!))
      .lte('plan_date', dates[dates.length - 1]!)
    if (planError) return { ...result, skipped: 'read_failed' }
    const rows = (planData ?? []) as unknown as { user_id: string; plan_date: string }[]
    const datesOf = new Map<string, string[]>()
    for (const r of rows) datesOf.set(r.user_id, [...(datesOf.get(r.user_id) ?? []), r.plan_date])
    const plans = rows.filter((r) => due.get(r.user_id)?.date === r.plan_date && firstOfWeek(r.plan_date, datesOf.get(r.user_id) ?? []))
    if (plans.length === 0) return result

    for (const plan of plans) {
      if (result.sent >= deps.budget) break
      const row = parsePlanRow(plan)
      if (!row || row.stops.length === 0) continue
      // The day as the planner shows it: listed places only, that date's hours.
      const places = await loadPlannerPlaces(
        service,
        row.stops.map((s) => s.id),
        { date: row.date, timezone: due.get(plan.user_id)?.timezone ?? null }
      )
      const opts = { start: row.start, until: row.until, busy: row.busy, mode: row.mode }
      const timed = retime(restore(row.stops, places, opts), places, opts)
      if (timed.length === 0) continue

      const footer = habitFooter(plan.user_id, DAY_PLAN_KIND)
      if (!footer) continue
      const address = await deps.emailOf(service, plan.user_id).catch(() => null)
      if (!address) {
        result.noEmail++
        continue
      }
      const claim = await claimSend(service, { userId: plan.user_id, kind: DAY_PLAN_KIND, ref: planRef(row.date), now })
      if (claim !== 'claimed') {
        result.held[claim] = (result.held[claim] ?? 0) + 1
        continue
      }
      const email = {
        day: dayLabel(row.date),
        items: emailItems(timed, row.busy),
        planUrl: habitLink(planPath(row.date), DAY_PLAN_KIND),
        routes: dayRoutes(timed, row.busy, row.mode),
        footer,
      }
      await deps.send({
        to: address,
        subject: dayPlanSubject(email.day, timed[0]!.place.name, timed.length),
        react: <DayPlanEmail {...email} />,
        text: dayPlanText(email),
        headers: listUnsubscribeHeaders(plan.user_id, DAY_PLAN_KIND),
      })
      result.sent++
      result.sentTo.add(plan.user_id)
    }
    return result
  } catch {
    return { ...result, skipped: 'read_failed' }
  }
}
