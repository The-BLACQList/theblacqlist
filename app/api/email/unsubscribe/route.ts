import { NextRequest, NextResponse } from 'next/server'

import { isNotifyPref } from '@/lib/notify/kinds'
import { turnOffPref } from '@/lib/notify/send'
import { unsubscribeTokenValid } from '@/lib/notify/token'
import { createServiceClient } from '@/lib/supabase/server'

/**
 * =============================================================================
 * One-click unsubscribe for the habit emails (ticket 361)
 * =============================================================================
 *
 * POST turns one switch off. Two callers:
 *   * a mail app, from the List-Unsubscribe header (RFC 8058): the link's
 *     ?u= ?k= ?t= are in the URL and the body is "List-Unsubscribe=One-Click".
 *     It gets a bare 200.
 *   * the confirm page's form (/email/unsubscribe), which posts the same
 *     three fields plus from=page and is sent back to that page.
 *
 * GET never changes anything: link checkers and mail scanners open links, so
 * a GET only forwards to the confirm page. No sign-in is needed; ?t= is an
 * HMAC of the member and switch under EMAIL_PREFS_SECRET. Works with the
 * habits flag off, because leaving is always allowed.
 * =============================================================================
 */

export const dynamic = 'force-dynamic'

function field(form: FormData | null, url: URL, name: string): string | null {
  const fromForm = form?.get(name)
  if (typeof fromForm === 'string' && fromForm) return fromForm
  return url.searchParams.get(name)
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const url = request.nextUrl
  const form = await request.formData().catch(() => null)
  const userId = field(form, url, 'u')
  const pref = field(form, url, 'k')
  const token = field(form, url, 't')
  const fromPage = form?.get('from') === 'page'

  const back = (status: 'done' | 'bad' | 'error') => {
    const to = new URL('/email/unsubscribe', url.origin)
    to.searchParams.set('status', status)
    if (isNotifyPref(pref)) to.searchParams.set('k', pref)
    return NextResponse.redirect(to, 303)
  }

  if (!unsubscribeTokenValid(userId, pref, token) || !isNotifyPref(pref) || !userId) {
    return fromPage ? back('bad') : NextResponse.json({ error: 'not found' }, { status: 404 })
  }

  const ok = await turnOffPref(createServiceClient(), userId, pref)
  if (!ok) {
    console.error(`[unsubscribe] turning off ${pref} for ${userId} failed`)
    return fromPage ? back('error') : NextResponse.json({ ok: false }, { status: 500 })
  }
  return fromPage ? back('done') : NextResponse.json({ ok: true })
}

export function GET(request: NextRequest): NextResponse {
  const to = new URL('/email/unsubscribe', request.nextUrl.origin)
  for (const name of ['u', 'k', 't']) {
    const value = request.nextUrl.searchParams.get(name)
    if (value) to.searchParams.set(name, value)
  }
  return NextResponse.redirect(to, 303)
}
