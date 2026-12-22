import { createServerClient } from '@supabase/ssr'
import { type NextRequest, NextResponse } from 'next/server'

import {
  FIRST_TOUCH_COOKIE,
  FIRST_TOUCH_MAX_AGE,
  encodeFirstTouch,
  firstTouchFrom,
} from '@/lib/analytics/first-touch'
import { isFeatureEnabled } from '@/lib/env'
import { SOON_FEATURES, earlyOpenFlag, isSoonFeature, matchSoonFeature } from '@/lib/features/opening-soon'
import { canonicalDiscoverQuery, canonicalTabQuery } from '@/lib/listings/discover-params'

// Route prefixes that require a valid session.
// Admin role checks (admin vs super_admin) are performed server-side
// inside each /admin page — the Edge Runtime cannot make DB queries.
const AUTH_REQUIRED_PREFIXES = [
  '/dashboard',
  '/account',
  // Ticket 374: the /claim search is public; claiming one page asks for sign-in.
  '/claim/',
  '/add-business',
  '/onboarding',
  '/admin',
]

// Auth pages redirect to /dashboard when the user is already signed in.
const AUTH_PAGES = ['/sign-in', '/sign-up', '/sign-in/link']

// Cookie that persists a coming-soon bypass once the secret ?preview token is used.
const COMING_SOON_COOKIE = 'bl_preview'

// Paths that stay reachable while COMING_SOON_MODE is on, even with no bypass.
//
// The auth entries exist so a failed auth link fails *legibly*. An expired or
// cross-browser confirmation link lands on /sign-in?error=…; without this the
// gate below bounced it to /coming-soon and wiped the query string, so the
// person saw a marketing page and no explanation. Line ~103 already carries a
// deliberate exception to keep ?error from being swallowed — the gate above it
// swallowed it anyway. These finish what that exception was for. The same trap
// applies to password reset, which reaches real account holders, not just
// testers.
//
// /sign-up is deliberately NOT here. Any authenticated user bypasses the gate
// (`bypass = hasValidToken || !!user` below), so a publicly reachable sign-up
// page is a public door into the gated site. Testers do not need it: the invite
// link is /sign-up?preview=<token>, which sets the cookie and serves the page in
// one response, allowlist or not.
//
// /join IS here (2026-09-21, flyer / QR admission). It is not a page: the route
// handler checks ?code= against TESTER_FLYER_CODE in constant time and either
// sets the same bl_preview cookie this file checks and redirects to /sign-up,
// or redirects to /coming-soon. Without a code it is a redirect to /coming-soon,
// so allowlisting it opens nothing that the flyer code does not open.
const COMING_SOON_ALLOWED_PATHS = [
  '/coming-soon',
  '/api',
  '/auth',
  '/join',
  // One-tap tester links. The page holds no secret and opens nothing without a
  // valid token, which lives in the URL fragment and never reaches this proxy.
  // Same reasoning as /join: a tester must reach it while the gate is up.
  '/t',
  '/sign-in',
  '/verify-email',
  '/forgot-password',
  '/reset-password',
  // Public legal pages (2026-10-16). They hold no secrets, and the policy
  // update notice email links to them, so a signed-out reader must be able to
  // open them while the gate is up. Their /upcoming pages ride along as
  // segments beneath each path.
  '/privacy',
  '/terms',
  '/cookies',
  // Community Guidelines (ticket 299): the Terms link to it, and the restrict
  // and ban emails (ticket 303) will too.
  '/guidelines',
  // Habit email unsubscribe (ticket 361): the link in every habit email must
  // work signed out, gate up or not. It opens nothing without a valid token.
  '/email/unsubscribe',
]

export async function proxy(request: NextRequest) {
  // supabaseResponse must be mutated — not replaced — so cookies are forwarded
  // correctly between the browser, the middleware, and the Server Components.
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // getUser() is required here — it refreshes the session token in the cookie.
  // Do not add any code between createServerClient and getUser().
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { pathname } = request.nextUrl

  // ─── Where a visitor came from (ticket 234) ────────────────────────────────
  // A signed-out page visit that arrives with campaign tags or from another site
  // keeps that in bl_ft (lib/analytics/first-touch.ts) unless it is already
  // set: first touch wins. signUpAction saves it with the new account. It is
  // stamped on whatever this proxy answers, including the coming-soon bounce
  // below, which drops the query string the tags arrived in.
  const touch =
    !user && request.method === 'GET' && !pathname.startsWith('/api') && !request.cookies.has(FIRST_TOUCH_COOKIE)
      ? firstTouchFrom(request.nextUrl.searchParams, request.headers.get('referer'), request.nextUrl.hostname)
      : null
  const done = <T extends NextResponse>(res: T): T => {
    if (touch) {
      res.cookies.set(FIRST_TOUCH_COOKIE, encodeFirstTouch(touch), {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: FIRST_TOUCH_MAX_AGE,
      })
    }
    return res
  }

  // ─── Coming-soon gate ──────────────────────────────────────────────────────
  // While COMING_SOON_MODE is on, the public is redirected to /coming-soon.
  // Founder + testers bypass with ?preview=<token> (which sets a persistent
  // cookie) or with any authenticated session. Server-only env vars — the token
  // never reaches the client.
  if (process.env.COMING_SOON_MODE === 'true') {
    const token = process.env.COMING_SOON_BYPASS_TOKEN
    const queryToken = request.nextUrl.searchParams.get('preview')
    const cookieToken = request.cookies.get(COMING_SOON_COOKIE)?.value
    const hasValidToken = !!token && (queryToken === token || cookieToken === token)

    // First visit with a valid ?preview token → persist the bypass for next time.
    if (token && queryToken === token) {
      supabaseResponse.cookies.set(COMING_SOON_COOKIE, token, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 30, // 30 days
      })
    }

    const bypass = hasValidToken || !!user
    // Exact match or a real path segment beneath it. `startsWith` alone would
    // also let through a sibling like /sign-inbox that nobody meant to open.
    const isAllowed = COMING_SOON_ALLOWED_PATHS.some(
      (allowed) => pathname === allowed || pathname.startsWith(`${allowed}/`)
    )

    if (!bypass && !isAllowed) {
      const url = request.nextUrl.clone()
      url.pathname = '/coming-soon'
      url.search = ''
      return done(NextResponse.redirect(url))
    }
  } else if (pathname === '/coming-soon' || pathname.startsWith('/coming-soon/')) {
    // Ticket 328: once the site is open, the holding page has nothing to hold.
    // It still says "Launching soon" and has no way into the site, and old links,
    // /join with a bad code and the tester "Join the Waitlist" button all lead
    // here. Send them to the home page instead.
    const url = request.nextUrl.clone()
    url.pathname = '/'
    url.search = ''
    return done(NextResponse.redirect(url))
  }

  // ─── Opening-soon covers (ticket 122) ───────────────────────────────────────
  // Marketplace, Jobs and The Collective are built but not open. While a flag is
  // off, the feature's pages render the /soon/<feature> cover in place (a
  // rewrite, so the address bar keeps the link people followed) and its public
  // data APIs answer 403. This runs before the auth check on purpose: someone
  // signed out who follows a link to /account/receipts should see what is coming,
  // not a sign-in wall for something they can't use yet.
  //
  // It lives here rather than in the pages because several of them are static or
  // ISR, and a flag read during prerendering is frozen at build (lib/env.ts).
  const covered = matchSoonFeature(pathname)
  const early = covered && earlyOpenFlag(pathname, covered.feature)
  if (covered && !isFeatureEnabled(SOON_FEATURES[covered.feature].flag) && !(early && isFeatureEnabled(early))) {
    if (covered.kind === 'api') {
      return NextResponse.json(
        { error: `${SOON_FEATURES[covered.feature].name} isn't open yet.`, code: 'FEATURE_NOT_OPEN' },
        { status: 403 }
      )
    }
    const url = request.nextUrl.clone()
    url.pathname = `/soon/${covered.feature}`
    url.search = ''
    const rewrite = NextResponse.rewrite(url, { request })
    // Keep any refreshed session cookie getUser() just set.
    supabaseResponse.cookies.getAll().forEach((cookie) => rewrite.cookies.set(cookie))
    return done(rewrite)
  }

  // Once a feature opens, its cover page sends people to the real thing.
  if (pathname.startsWith('/soon/')) {
    const feature = pathname.split('/')[2] ?? ''
    if (isSoonFeature(feature) && isFeatureEnabled(SOON_FEATURES[feature].flag)) {
      return done(NextResponse.redirect(new URL(SOON_FEATURES[feature].home, request.url)))
    }
  }

  // Unauthenticated access to protected routes → redirect to sign-in
  const requiresAuth = AUTH_REQUIRED_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  if (requiresAuth && !user) {
    const url = request.nextUrl.clone()
    url.pathname = '/sign-in'
    // Ticket 370: keep the query too (/dashboard?share=, /claim?plan=), and
    // only as `next`, not loose on /sign-in. The hash never reaches the server.
    url.search = ''
    url.searchParams.set('next', pathname + request.nextUrl.search)
    return done(NextResponse.redirect(url))
  }

  // Authenticated user visiting sign-in or sign-up → redirect to account
  // (Redirects to /dashboard once the owner dashboard is built).
  // Exception: when the URL carries an ?error (e.g. an auth-callback failure
  // redirected here), let the page render so the error is shown rather than
  // swallowed by a bounce to /account.
  if (user && AUTH_PAGES.includes(pathname) && !request.nextUrl.searchParams.has('error')) {
    const url = request.nextUrl.clone()
    url.pathname = '/account'
    return done(NextResponse.redirect(url))
  }

  // Legacy "Open now" links (`/discover?open=now`) → the canonical `open_now=1`.
  // This used to be a redirect() inside the discover page. It moved here when
  // discover got a loading.tsx: a loading boundary streams the page, the 200 is
  // already sent by the time the page runs, and the redirect degraded to a
  // client-side hop. Here it is still a real 307.
  // Old `?type=creator` / `?type=event` links → the Creators / Events tab
  // (ticket 322), on /discover and on a city's Discover page alike.
  if (pathname === '/discover') {
    const canonical = canonicalDiscoverQuery(Object.fromEntries(request.nextUrl.searchParams))
    if (canonical !== null) {
      return done(NextResponse.redirect(new URL(`/discover${canonical}`, request.url)))
    }
  } else if (/^\/discover\/[^/]+$/.test(pathname)) {
    const canonical = canonicalTabQuery(Object.fromEntries(request.nextUrl.searchParams))
    if (canonical !== null) {
      return done(NextResponse.redirect(new URL(`${pathname}${canonical}`, request.url)))
    }
  }

  return done(supabaseResponse)
}

export const config = {
  matcher: [
    // Run on all paths except Next.js internals, static assets, and the
    // Supabase health check so it never blocks non-page requests.
    //
    // /api/map/tiles is excluded on purpose. It proxies byte ranges of a public
    // PMTiles archive, nothing in it is per-user, and the map fires 20 to 35 of
    // these per three-step zoom. Every one used to run getUser() above, which
    // is a Supabase auth round trip for any signed-in visitor: tile TTFB went
    // from ~30 ms signed out to ~130 ms signed in on the same machine
    // [Measured - Playwright harness, local dev vs staging, 2026-09-21]. That
    // is the zoom lag testers feel. The coming-soon gate already allowlists
    // /api, so nothing about who may reach the tiles changes here.
    '/((?!_next/static|_next/image|favicon\\.ico|sitemap\\.xml|robots\\.txt|api/map/tiles|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|pbf)$).*)',
  ],
}
