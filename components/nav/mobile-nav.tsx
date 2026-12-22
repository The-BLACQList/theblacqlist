'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Menu, ShieldCheck } from 'lucide-react'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { Separator } from '@/components/ui/separator'
import { Button } from '@/components/ui/button'
import { GoldBrandMark } from '@/components/ui/gold-brand-mark'
import { Trademark } from '@/components/ui/trademark'
import { ReportMenuItem } from '@/components/nav/ReportMenuItem'
import { cn } from '@/lib/utils'
import { signOutAction } from '@/lib/actions/auth/signOut'
import { SoonPill } from '@/components/ui/soon-pill'
import { TakeTheTourLink } from '@/components/site-tour/TakeTheTourLink'
import { MAIN_NAV_LINKS, type NavLink } from '@/components/nav/nav-links'

interface Props {
  isSignedIn: boolean
  /** Resolved server-side in PublicHeader. Gates the link only — /admin still guards itself. */
  isAdmin: boolean
  /** The My Account links (accountMenuLinks): My Business first for owners (ticket 252). */
  accountLinks?: NavLink[]
  /** The Collective isn't open yet (ticket 122). Its link stays, with a "Soon" pill. */
  collectiveSoon: boolean
  /** The main links from PublicHeader (mainNavLinks): Shop is in them while it is open. */
  navLinks?: NavLink[]
  /** The site tour is on (ticket 280); the date this account first saw it. */
  tour?: { seenAt: string | null } | null
}

export function MobileNav({
  isSignedIn,
  isAdmin,
  accountLinks = [],
  collectiveSoon,
  navLinks = MAIN_NAV_LINKS,
  tour = null,
}: Props) {
  const [isOpen, setIsOpen] = useState(false)
  const pathname = usePathname()
  const prevPathname = useRef(pathname)
  const menuRef = useRef<HTMLButtonElement>(null)
  const handingOff = useRef(false)

  // Close the drawer when the route changes (e.g. browser back/forward)
  useEffect(() => {
    if (prevPathname.current !== pathname) {
      prevPathname.current = pathname
      setIsOpen(false)
    }
  }, [pathname])

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetTrigger asChild>
        <button
          ref={menuRef}
          aria-label="Open navigation menu"
          aria-expanded={isOpen}
          className={cn(
            'flex h-11 w-11 items-center justify-center rounded-md text-cream',
            'hover:text-gold transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-2 focus-visible:ring-offset-deep-bg'
          )}
        >
          <Menu className="h-6 w-6" aria-hidden="true" />
        </button>
      </SheetTrigger>

      <SheetContent
        side="right"
        className="bg-deep-bg border-charcoal/30 p-0 w-4/5 max-w-sm"
        onCloseAutoFocus={(e) => {
          // Handing off to the report dialog: leave focus with it.
          if (handingOff.current) {
            handingOff.current = false
            e.preventDefault()
          }
        }}
      >
        {/* Visually hidden title + description for screen reader accessibility */}
        <SheetTitle className="sr-only">Navigation menu</SheetTitle>
        <SheetDescription className="sr-only">
          Browse The BLACQList and access your account.
        </SheetDescription>

        <div className="flex flex-col h-full px-6 py-6">
          {/* Logo: node-Q mark + Jost wordmark */}
          <Link
            href="/"
            aria-label="The BLACQList home"
            className="group flex items-center gap-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-2 focus-visible:ring-offset-deep-bg"
            onClick={() => setIsOpen(false)}
          >
            <GoldBrandMark className="h-7 w-7" />
            <span className="font-headline text-base font-medium tracking-[0.14em] text-white group-hover:text-gold transition-colors">
              THE BLACQLIST
              <Trademark />
            </span>
          </Link>

          <Separator className="my-6 bg-charcoal/40" />

          {/* Nav links */}
          <nav aria-label="Mobile navigation">
            <ul className="flex flex-col gap-1">
              {navLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    onClick={() => setIsOpen(false)}
                    aria-current={pathname === link.href ? 'page' : undefined}
                    className={cn(
                      'flex items-center min-h-[48px] px-2 rounded-md font-subhead text-base transition-colors',
                      'text-cream hover:text-gold hover:bg-white/5',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold',
                      pathname === link.href && 'text-gold'
                    )}
                  >
                    {link.label}
                    {link.href === '/flow-map' && collectiveSoon && <SoonPill className="ml-2" />}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <Separator className="my-6 bg-charcoal/40" />

          {/* Auth actions */}
          <div className="flex flex-col gap-3">
            {isSignedIn ? (
              <>
                {isAdmin && (
                  <Button
                    variant="outline"
                    className="w-full h-12 border-amber-gold/50 text-gold bg-transparent hover:bg-amber-gold/10 hover:text-gold font-subhead"
                    asChild
                  >
                    <Link href="/admin" onClick={() => setIsOpen(false)}>
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      Admin
                    </Link>
                  </Button>
                )}
                <section aria-labelledby="mobile-account-heading" data-testid="mobile-account-menu">
                  <h2
                    id="mobile-account-heading"
                    className="px-2 pb-1 font-subhead text-sm font-bold uppercase tracking-[0.12em] text-gold"
                  >
                    My Account
                  </h2>
                  <ul className="flex flex-col gap-1">
                    {accountLinks.map((link) => (
                      <li key={link.href}>
                        <Link
                          href={link.href}
                          onClick={() => setIsOpen(false)}
                          aria-current={pathname === link.href ? 'page' : undefined}
                          className={cn(
                            'flex items-center min-h-[48px] px-2 rounded-md font-subhead text-base transition-colors',
                            'text-cream hover:text-gold hover:bg-white/5',
                            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold',
                            pathname === link.href && 'text-gold'
                          )}
                        >
                          {link.label}
                        </Link>
                      </li>
                    ))}
                    {tour && (
                      <TakeTheTourLink
                        as="li"
                        from="menu"
                        accountSeenAt={tour.seenAt}
                        onStart={() => setIsOpen(false)}
                        className={cn(
                          'flex w-full items-center min-h-[48px] px-2 rounded-md text-left font-subhead text-base transition-colors',
                          'text-cream hover:text-gold hover:bg-white/5',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold'
                        )}
                      />
                    )}
                    <ReportMenuItem
                      onReport={(open) => {
                        handingOff.current = true
                        setIsOpen(false)
                        // Focus goes back to the menu button when the report closes.
                        open(menuRef.current)
                      }}
                      className={cn(
                        'flex w-full items-center min-h-[48px] px-2 rounded-md text-left font-subhead text-base transition-colors',
                        'text-cream hover:text-gold hover:bg-white/5',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold'
                      )}
                    />
                  </ul>
                </section>
                <form action={signOutAction} onSubmit={() => setIsOpen(false)}>
                  <Button
                    type="submit"
                    className="w-full h-12 border border-amber-gold text-gold bg-transparent hover:bg-amber-gold/10 font-subhead font-bold"
                    variant="outline"
                  >
                    Sign Out
                  </Button>
                </form>
              </>
            ) : (
              <>
                <Button
                  variant="outline"
                  className="w-full h-12 border-cream/50 text-cream bg-transparent hover:bg-white/5 hover:text-cream font-subhead"
                  asChild
                >
                  <Link href="/sign-in" onClick={() => setIsOpen(false)}>
                    Sign In
                  </Link>
                </Button>
                <Button
                  className="w-full h-12 bg-amber-gold text-brand-black hover:bg-amber-gold/90 font-subhead font-bold"
                  asChild
                >
                  <Link href="/sign-up" onClick={() => setIsOpen(false)}>
                    Sign Up
                  </Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
