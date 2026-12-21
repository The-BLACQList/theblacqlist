import { NextResponse } from 'next/server'

/** Ticket 414 (founder 12-20): the calendar file moved with the planner, to /account/plan/calendar. */
export function GET(request: Request) {
  const url = new URL(request.url)
  return NextResponse.redirect(new URL(`/account/plan/calendar${url.search}`, url.origin), 308)
}
