import { Suspense } from 'react'
import Link from 'next/link'
import { X } from 'lucide-react'

import { cn } from '@/lib/utils'
import { isFeatureEnabled } from '@/lib/env'
import { Container } from '@/components/layout/container'
import { GoldBrandMark } from '@/components/ui/gold-brand-mark'
import { TRADEMARK_NOTICE } from '@/components/ui/trademark'
import { TakeTheTourLink } from '@/components/site-tour/TakeTheTourLink'
import { createClient } from '@/lib/supabase/server'
import { SoonPill } from '@/components/ui/soon-pill'
import { isCovered } from '@/lib/features/covered'
import type { SoonFeature } from '@/lib/features/opening-soon'

// ─── Inline SVG icons for social platforms not in this lucide-react version ──

function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('h-5 w-5', className)}
      aria-hidden="true"
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  )
}

function LinkedInIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('h-5 w-5', className)}
      aria-hidden="true"
    >
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
      <rect width="4" height="12" x="2" y="9" />
      <circle cx="4" cy="4" r="2" />
    </svg>
  )
}

function TikTokIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={cn('h-5 w-5', className)}
      aria-hidden="true"
    >
      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.69a8.21 8.21 0 0 0 4.79 1.53V6.77a4.85 4.85 0 0 1-1.02-.08z" />
    </svg>
  )
}

// ─── Footer column data ───────────────────────────────────────────────────────

interface FooterLink {
  label: string
  href: string
  active: boolean
  /** Built but not open yet (ticket 122). The link stays and gets a "Soon" pill while covered. */
  soon?: SoonFeature
}

interface FooterColumn {
  heading: string
  links: FooterLink[]
}

const columns: FooterColumn[] = [
  {
    heading: 'Platform',
    links: [
      { label: 'Discover', href: '/discover', active: true },
      { label: 'Map', href: '/map', active: true },
      { label: 'Search', href: '/search', active: true },
      { label: 'Collections', href: '/collections', active: true },
      { label: 'Events', href: '/events', active: true },
      { label: 'Jobs', href: '/jobs', active: true, soon: 'jobs' },
      { label: 'Marketplace', href: '/marketplace', active: true, soon: 'marketplace' },
      { label: 'The Collective', href: '/flow-map', active: true, soon: 'collective' },
      { label: 'BLACQLight', href: '/blacqlight', active: true },
    ],
  },
  {
    heading: 'For Businesses',
    links: [
      { label: 'For Business', href: '/for-business', active: true },
      { label: 'List Your Business', href: '/for-business#start', active: true },
      { label: 'Pricing', href: '/pricing', active: true },
      { label: 'For Vendors', href: '/for-vendors', active: true },
      { label: 'For Sponsors', href: '/for-sponsors', active: true },
    ],
  },
  {
    heading: 'Company',
    links: [
      { label: 'About', href: '/about', active: true },
      { label: 'Contact', href: '/contact', active: true },
      { label: 'Press', href: '/press', active: false },
    ],
  },
  {
    heading: 'Community',
    links: [
      { label: 'The BLACQLight', href: '/blacqlight', active: true },
      { label: 'City Guides', href: '/guides', active: true },
    ],
  },
]

/**
 * `/add-event` and `/add-job` call notFound() while FEATURE_POSTING_SUBMISSIONS
 * is off, so they can only be linked when the flag is on. The check has to
 * happen inside the component — `columns` is module scope, evaluated once at
 * import, which would freeze the flag at build time instead of reading it per
 * request.
 */
function resolveColumns(canPost: boolean): FooterColumn[] {
  if (!canPost) return columns

  return columns.map((col) =>
    col.heading === 'For Businesses'
      ? {
          ...col,
          links: [
            ...col.links,
            { label: 'Post an Event', href: '/add-event', active: true },
            { label: 'Post a Job', href: '/add-job', active: true, soon: 'jobs' },
          ],
        }
      : col
  )
}

// ─── Take the Tour (ticket 280, DR-009) ───────────────────────────────────────

/** Signed out only: members have it in My Account. */
async function FooterTour() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (data.user) return null
  return (
    <TakeTheTourLink
      from="footer"
      className="text-gray-400 hover:text-white text-xs font-subhead transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-2 focus-visible:ring-offset-black"
    />
  )
}

// ─── PublicFooter ─────────────────────────────────────────────────────────────

export function PublicFooter() {
  const resolvedColumns = resolveColumns(isFeatureEnabled('postingSubmissions'))

  return (
    <footer className="bg-black text-white">
      <Container className="py-12 md:py-16">
        {/* ── Top section: logo + tagline + social ───────────────────────── */}
        <div>
          <Link
            href="/"
            aria-label="The BLACQList home"
            className="inline-flex items-center gap-2.5 mb-5 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-2 focus-visible:ring-offset-black"
          >
            <GoldBrandMark className="h-8 w-8" />
            <span className="font-headline text-lg font-medium tracking-[0.14em] text-white">
              THE BLACQLIST
            </span>
          </Link>
          <p className="font-headline text-3xl md:text-4xl text-cream mb-4">Find &amp; Be Found.</p>

          <div className="flex items-center gap-4">
            <Link
              href="https://instagram.com/theblacqlist"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="The BLACQList on Instagram"
              className="text-gray-400 hover:text-white transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            >
              <InstagramIcon />
            </Link>

            <Link
              href="https://x.com/theblacqlist"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="The BLACQList on X (Twitter)"
              className="text-gray-400 hover:text-white transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </Link>

            <Link
              href="https://linkedin.com/company/theblacqlist"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="The BLACQList on LinkedIn"
              className="text-gray-400 hover:text-white transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            >
              <LinkedInIcon />
            </Link>

            <Link
              href="https://tiktok.com/@theblacqlist"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="The BLACQList on TikTok"
              className="text-gray-400 hover:text-white transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            >
              <TikTokIcon />
            </Link>
          </div>
        </div>

        {/* ── Separator ─────────────────────────────────────────────────── */}
        <div className="bg-charcoal/30 h-px my-8" aria-hidden="true" />

        {/* ── Column grid ───────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
          {resolvedColumns.map((col) => (
            <div key={col.heading}>
              <h3 className="text-gold text-xs uppercase tracking-wider font-subhead font-bold mb-3">
                {col.heading}
              </h3>
              <ul className="flex flex-col gap-2">
                {col.links.map((link) =>
                  link.active ? (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="inline-flex items-center gap-1.5 text-gray-400 hover:text-white text-sm font-subhead transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-2 focus-visible:ring-offset-black"
                      >
                        {link.label}
                        {link.soon && isCovered(link.soon) && <SoonPill />}
                      </Link>
                    </li>
                  ) : (
                    <li key={link.label}>
                      {/* Not interactive — sr-only suffix is more reliable than aria-label on a span */}
                      <span className="text-gray-400 text-sm font-subhead pointer-events-none cursor-not-allowed">
                        {link.label}
                        <span className="sr-only"> (coming soon)</span>
                      </span>
                    </li>
                  )
                )}
              </ul>
            </div>
          ))}
        </div>

        {/* ── Separator ─────────────────────────────────────────────────── */}
        <div className="bg-charcoal/30 h-px mt-10 mb-6" aria-hidden="true" />

        {/* ── Legal row ─────────────────────────────────────────────────── */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="space-y-1">
            <p className="text-gray-400 text-xs font-subhead">&copy; 2026 The BLACQList</p>
            <p className="text-gray-400 text-xs font-subhead">{TRADEMARK_NOTICE}</p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/privacy"
              className="text-gray-400 hover:text-white text-xs font-subhead transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            >
              Privacy Policy
            </Link>
            <Link
              href="/terms"
              className="text-gray-400 hover:text-white text-xs font-subhead transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            >
              Terms of Service
            </Link>
            <Link
              href="/cookies"
              className="text-gray-400 hover:text-white text-xs font-subhead transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            >
              Cookie Policy
            </Link>
            <Link
              href="/how-ranking-works"
              className="text-gray-400 hover:text-white text-xs font-subhead transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            >
              How Ranking Works
            </Link>
            <Link
              href="/guidelines"
              className="text-gray-400 hover:text-white text-xs font-subhead transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            >
              Community Guidelines
            </Link>
            {isFeatureEnabled('siteTour') && (
              <Suspense fallback={null}>
                <FooterTour />
              </Suspense>
            )}
          </div>
        </div>
      </Container>
    </footer>
  )
}
