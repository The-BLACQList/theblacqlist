// Ticket 414 (founder 12-20: "make sure it's taking the user's current
// location into account"): Plan Your Day starts from where the member is when
// their browser shares it, else from their area (home town or city).
//
// The point is rounded to 2 decimals (about half a mile): enough to find
// places nearby and rank the first stop, never a street address. It lives in
// a short cookie on this browser only (2 hours, so "current" stays current),
// is never written to the database, and the AI helper only ever sees miles.

import type { LatLng } from '@/lib/map/distance'

export const PLAN_NEAR_COOKIE = 'bl_plan_near'
/** Only the planner (and its actions, which post to it) reads it. */
export const PLAN_NEAR_PATH = '/account/plan'
/** Two hours: a location older than that isn't "current". */
export const PLAN_NEAR_MAX_AGE = 2 * 60 * 60

/** About half a mile. */
export function roundNear(v: number): number {
  return Math.round(v * 100) / 100
}

function valid(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  )
}

/** The cookie value for a point, rounded: "33.75,-84.39". Null for anything that isn't a real point. */
export function nearValue(p: { lat: unknown; lng: unknown } | null | undefined): string | null {
  if (!p || !valid(p.lat, p.lng)) return null
  return `${roundNear(p.lat as number)},${roundNear(p.lng as number)}`
}

/** The point in the cookie, or null. */
export function readPlanNear(value: string | undefined | null): LatLng | null {
  const m = value?.match(/^(-?\d{1,2}(?:\.\d{1,2})?),(-?\d{1,3}(?:\.\d{1,2})?)$/)
  if (!m) return null
  const lat = Number(m[1])
  const lng = Number(m[2])
  return valid(lat, lng) ? { lat, lng } : null
}
