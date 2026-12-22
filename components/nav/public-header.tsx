import Link from 'next/link'
import { ShieldCheck } from 'lucide-react'
import { Container } from '@/components/layout/container'
import { MobileNav } from '@/components/nav/mobile-nav'
import { HeaderSearch } from '@/components/nav/HeaderSearch'
import { isFeatureEnabled } from '@/lib/env'
import { GoldBrandMark } from '@/components/ui/gold-brand-mark'
import { Trademark } from '@/components/ui/trademark'
import { createClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { getAdminRole } from '@/lib/admin/guard'
import { signOutAction } from '@/lib/actions/auth/signOut'
import { isCovered } from '@/lib/features/covered'
import { SITE_TOUR_SEEN_METADATA } from '@/lib/site-tour/state'
import { SoonPill } from '@/components/ui/soon-pill'
import { accountMenuLinks, MAIN_NAV_LINKS, mainNavLinks } from '@/components/nav/nav-links'
import { AccountMenu } from '@/components/nav/AccountMenu'
import { MessagesNavLink } from '@/components/nav/MessagesNavLink'
import { CartNavLink } from '@/components/nav/CartNavLink'
import { isShopSelling } from '@/lib/marketplace/purchasable'
import { getCartCount } from '@/lib/marketplace/cart/getCart'
import { getUnreadMessageCount, ownsAnyPage } from '@/lib/messaging/loaders'

export async function PublicHeader() {
  const [supabase, user] = await Promise.all([createClient(), getRequestUser()])
  const isSignedIn = !!user

  // One indexed single-row lookup, and only for signed-in visitors. The header
  // is already dynamic because of getUser(), so this adds a query, not a
  // rendering-strategy change. Admins had no way into /admin except typing it.
  // The unread count rides the same round-trip; undefined hides the link
  // (signed out, or messaging off).
  // Page owners read everything in the dashboard inbox (one inbox).
  const messagingOn = isFeatureEnabled('messaging')
  const [adminRole, messagesUnread, ownsPages] = user
    ? await Promise.all([
        getAdminRole(user.id),
        messagingOn ? getUnreadMessageCount(supabase) : Promise.resolve(undefined),
        // Also drives "My Business" (ticket 252), so it runs with messaging off too.
        ownsAnyPage(supabase, user.id),
      ])
    : [null, undefined, false]
  const isAdmin = adminRole !== null
  // Ticket 225: the cart shows only while the Shop is selling. Signed in, the
  // count is one indexed read; signed out, CartNavLink reads the browser's.
  const shopSelling = isShopSelling()
  const cartCount = shopSelling && user ? await getCartCount(supabase, user.id) : 0
  // My Business sits inside the My Account menu (founder 2026-11-21).
  const accountLinks = accountMenuLinks({
    isOwner: ownsPages,
    messagingOn: messagesUnread !== undefined,
  })
  const seenAt: unknown = user?.user_metadata?.[SITE_TOUR_SEEN_METADATA]
  const tour = isFeatureEnabled('siteTour')
    ? { seenAt: typeof seenAt === 'string' ? seenAt : null }
    : null
  const collectiveSoon = isCovered('collective')
  // Track 3: Shop sits in the main links once the Shop is open.
  const navLinks = mainNavLinks({ shop: isFeatureEnabled('marketplaceOpen') })
  // The search icon opens Search or ask Cue when the assistant is on; a plain
  // link to /search otherwise.
  const cue = isFeatureEnabled('aiAssistant')
  // Signed-in visitors carry the My Account menu and Sign Out (and Admin), which
  // overflowed the row below 1100px, so their full nav starts at xl. The Shop
  // link (Track 3) pushes Sign Up off a 1024px row the same way. Literal
  // classes so Tailwind keeps them.
  const wide = isSignedIn || navLinks.length > MAIN_NAV_LINKS.length
  const showFull = wide ? 'hidden xl:flex' : 'hidden lg:flex'
  const showCompact = wide ? 'flex xl:hidden' : 'flex lg:hidden'

  return (
    <header
      data-site-header=""
      className="fixed top-0 left-0 right-0 z-50 bg-deep-bg h-14 md:h-16"
    >
      <Container className="h-full">
        <nav
          aria-label="Main navigation"
          className="flex h-full items-center justify-between gap-4 whitespace-nowrap"
        >
          {/* Logo: node-Q mark + Jost wordmark */}
          <Link
            href="/"
            aria-label="The BLACQList home"
            className="group flex items-center gap-2 shrink-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-2 focus-visible:ring-offset-deep-bg"
          >
            <GoldBrandMark className="h-7 w-7 md:h-8 md:w-8" preload />
            <span className="font-headline text-base md:text-lg font-medium tracking-[0.14em] text-white group-hover:text-gold transition-colors">
              THE BLACQLIST
              <Trademark />
            </span>
          </Link>

          {/* Desktop nav links. Full nav from lg (xl when signed in): at md the
              links plus Sign In did not fit. */}
          <ul className={`${showFull} items-center gap-5 xl:gap-6 flex-1 ml-6 xl:ml-8`}>
            {navLinks.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="inline-flex items-center gap-1.5 font-subhead text-sm text-cream hover:text-gold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-2 focus-visible:ring-offset-deep-bg rounded-sm"
                >
                  {link.label}
                  {link.href === '/flow-map' && collectiveSoon && <SoonPill />}
                </Link>
              </li>
            ))}
          </ul>

          {/* Desktop right zone */}
          <div className={`${showFull} items-center gap-3`}>
            <HeaderSearch cue={cue} size="desktop" />

            {isSignedIn ? (
              <>
                {isAdmin && (
                  <Link
                    href="/admin"
                    className="inline-flex items-center gap-1.5 font-subhead text-sm text-gold hover:text-amber-gold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-2 focus-visible:ring-offset-deep-bg rounded-sm px-2 py-1"
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    Admin
                  </Link>
                )}
                {messagesUnread !== undefined && (
                  <MessagesNavLink unread={messagesUnread} owner={ownsPages} />
                )}
                {shopSelling && <CartNavLink signedIn initialCount={cartCount} />}
                <AccountMenu links={accountLinks} tour={tour} />
                <form action={signOutAction}>
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center h-9 px-4 rounded-md font-subhead text-sm font-bold border border-amber-gold text-gold hover:bg-amber-gold/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-2 focus-visible:ring-offset-deep-bg"
                  >
                    Sign Out
                  </button>
                </form>
              </>
            ) : (
              <>
                {shopSelling && <CartNavLink signedIn={false} initialCount={0} />}
                <Link
                  href="/sign-in"
                  className="font-subhead text-sm text-cream hover:text-gold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-2 focus-visible:ring-offset-deep-bg rounded-sm px-2 py-1"
                >
                  Sign In
                </Link>
                <Link
                  href="/sign-up"
                  className="inline-flex items-center justify-center h-9 px-4 rounded-md font-subhead text-sm font-bold bg-amber-gold text-brand-black hover:bg-amber-gold/90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-2 focus-visible:ring-offset-deep-bg"
                >
                  Sign Up
                </Link>
              </>
            )}
          </div>

          {/* Mobile right zone */}
          <div className={`${showCompact} items-center gap-1`}>
            <HeaderSearch cue={cue} size="mobile" />
            {messagesUnread !== undefined && (
              <MessagesNavLink unread={messagesUnread} owner={ownsPages} />
            )}
            {shopSelling && <CartNavLink signedIn={isSignedIn} initialCount={cartCount} />}
            <MobileNav
              isSignedIn={isSignedIn}
              isAdmin={isAdmin}
              accountLinks={accountLinks}
              collectiveSoon={collectiveSoon}
              navLinks={navLinks}
              tour={tour}
            />
          </div>
        </nav>
      </Container>
    </header>
  )
}
