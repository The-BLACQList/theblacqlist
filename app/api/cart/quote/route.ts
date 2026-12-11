// POST /api/cart/quote { lines } (ticket 225): prices a signed-out cart.
// Answers { view, lines }: the CartView, and the lines as the browser should
// now keep them (sold-out and unavailable lines dropped, quantities lowered
// to stock). Nothing is stored. 404 while the Shop is not selling.

import { NextResponse } from 'next/server'

import { invalid, linesSchema, openCartRequest, readJson } from '@/lib/marketplace/cart/api'
import { quoteLines } from '@/lib/marketplace/cart/getCart'

export const dynamic = 'force-dynamic'

export async function POST(req: Request): Promise<NextResponse> {
  const ctx = await openCartRequest(req.headers)
  if (ctx instanceof NextResponse) return ctx
  const parsed = linesSchema.safeParse(await readJson(req))
  if (!parsed.success) return invalid(parsed.error)
  const { view, lines } = await quoteLines(parsed.data.lines)
  return NextResponse.json({ data: { view, lines } }, { headers: { 'Cache-Control': 'no-store' } })
}
