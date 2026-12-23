import type { ReactNode } from 'react'
import Link from 'next/link'
import { Section } from '@/components/layout/section'
import { PageHeader } from '@/components/layout/page-header'
import { COOKIE_POLICY_UPDATE, DISCOVER_CITY_UPDATE, type PolicyVersion } from '@/lib/legal/policyUpdate'

interface CookiePolicyProps {
  /** `current` is the June 30 text. `next` adds the October 2026 update (ticket 139). */
  version: PolicyVersion
  /** Shown under the title, for the "update coming" or "preview" note. */
  notice?: ReactNode
  /** The Shop is selling (ticket 225): local storage also keeps a signed-out cart. */
  shopCart?: boolean
  /** The Shop is open (FEATURE_MARKETPLACE_OPEN): My List, saved lists and My Stores use this device's storage. */
  shopOpen?: boolean
  /** The city pick on Discover is on (ticket 441, discoverForYouOn). Names its cookie and moves the date. */
  discoverCity?: boolean
}

// [Needs professional review] The `isNext` block is the October 2026 update
// from docs/blacqlist/legal/ai-and-site-import-policy-update-2026-10.md.
export function CookiePolicy({
  version,
  notice,
  shopCart = false,
  shopOpen = false,
  discoverCity = false,
}: CookiePolicyProps) {
  const isNext = version === 'next'
  return (
    <>
      <Section variant="pale-lavender">
        <PageHeader
          title="Cookie Policy"
          subtitle={
            isNext
              ? `Last updated: ${(discoverCity ? DISCOVER_CITY_UPDATE : COOKIE_POLICY_UPDATE).postedOnLabel}`
              : 'Last updated: June 30, 2026'
          }
        />
        {notice}
      </Section>

      <Section variant="white">
        <div className="max-w-2xl space-y-10 font-body text-charcoal leading-relaxed">
          <nav aria-label="Page contents" className="rounded-xl border border-gray-100 bg-white px-5 py-4">
            <p className="font-subhead text-sm font-semibold text-brand-black mb-3">Contents</p>
            <ol className="list-decimal ml-5 space-y-1 text-sm">
              <li><a href="#what-are-cookies" className="text-amber hover:underline">What Are Cookies</a></li>
              <li><a href="#cookies-we-use" className="text-amber hover:underline">Cookies We Use</a></li>
              <li><a href="#what-we-dont-use" className="text-amber hover:underline">What We Do Not Use</a></li>
              <li><a href="#managing-cookies" className="text-amber hover:underline">Managing Cookies</a></li>
              <li><a href="#contact" className="text-amber hover:underline">Contact</a></li>
            </ol>
          </nav>

          <section id="what-are-cookies" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">1. What Are Cookies</h2>
            <p>
              Cookies are small text files stored on your device when you visit a website. They help
              the website remember information about your visit, such as keeping you signed in, and
              help us understand how the platform is being used so we can improve it.
            </p>
            <p>
              In addition to cookies, we use similar technologies like local storage for session
              management. This policy covers all such technologies collectively.
            </p>
            {/* Ticket 225. Shown while the Shop is selling. */}
            {shopCart && (
              <p>
                When you are signed out, local storage on your device also keeps your Shop cart, so
                it is still there when you come back. It joins your account cart when you sign in.
              </p>
            )}
          </section>

          <section id="cookies-we-use" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">2. Cookies We Use</h2>

            <div className="space-y-6">
              <div>
                <h3 className="font-subhead font-semibold text-brand-black mb-2">
                  Essential Cookies (Required)
                </h3>
                <p>
                  These cookies are strictly necessary for the platform to function. They manage
                  your authentication session and keep you signed in between pages. You cannot
                  opt out of essential cookies while using an authenticated session on the platform.
                </p>
                <ul className="list-disc list-inside space-y-1 pl-2 mt-2 text-sm">
                  <li>
                    <strong>sb-access-token</strong>: Supabase authentication token; required to
                    identify your session server-side
                  </li>
                  <li>
                    <strong>sb-refresh-token</strong>: Used to refresh your session without
                    requiring you to sign in again
                  </li>
                </ul>
                <p className="text-sm text-charcoal-soft mt-2">
                  These tokens are stored in httpOnly cookies and are not accessible to JavaScript
                  running in your browser, which reduces the risk of token theft.
                </p>
              </div>

              {/* Ticket 234. Moves the "Last updated" date (COOKIE_POLICY_UPDATE). */}
              <div>
                <h3 className="font-subhead font-semibold text-brand-black mb-2">
                  Where You Came From
                </h3>
                <p>
                  When you arrive from another website, or through a link with campaign tags, we
                  set one first-party cookie that remembers how you got here. If you create an
                  account, we save it with the account so we can learn which outreach brings
                  people in. It is never shared with anyone or used for advertising.
                </p>
                <ul className="list-disc list-inside space-y-1 pl-2 mt-2 text-sm">
                  <li>
                    <strong>bl_ft</strong>: the campaign tags in the link you followed (utm_source,
                    utm_medium and utm_campaign) and the name of the website that sent you, such as
                    instagram.com, but not the full address of that page. Set on your first such
                    visit and kept for 30 days
                  </li>
                  <li>
                    <strong>bl_src</strong>: notes that you came in through our printed flyer. Kept
                    for 30 days
                  </li>
                </ul>
              </div>

              {/* Shop sweep. Names each Shop item kept on your device. [Needs Privacy agent
                  review before the Shop goes live.] */}
              {(shopOpen || shopCart) && (
                <div>
                  <h3 className="font-subhead font-semibold text-brand-black mb-2">
                    Shop Storage on Your Device
                  </h3>
                  <p>
                    The Shop keeps a few things in your browser&apos;s storage on your device, not
                    in cookies. They are never sent to anyone for advertising, and you can remove
                    them by clearing your browser&apos;s site data.
                  </p>
                  <ul className="list-disc list-inside space-y-1 pl-2 mt-2 text-sm">
                    {shopCart && (
                      <li>
                        <strong>blacqlist.cart.v1</strong>: your Shop cart while you are signed
                        out, which items and how many. It joins your account cart when you sign in
                      </li>
                    )}
                    {shopOpen && (
                      <>
                        <li>
                          <strong>bq_working_list_v1</strong>: the lines you type on your Shop My
                          List, up to 30. It stays on this device until you clear the list
                        </li>
                        <li>
                          <strong>bq_saved_list_pending_v1</strong>: a list you asked to save
                          before signing in, so we can save it to your account once you do. Removed
                          once it is saved, or after a day
                        </li>
                        <li>
                          <strong>bq_saved_list_active_v1</strong>: the saved list you are shopping
                          again, so you can update it. Kept for this tab and cleared when you
                          close it
                        </li>
                        <li>
                          <strong>blacqlist.myStores.v1</strong>: the stores you picked while
                          signed out, kept as store numbers and nothing else. They join your
                          account when you sign in
                        </li>
                        <li>
                          <strong>blacqlist.myStores.notNow.v1</strong>: notes that you tapped Not
                          Now on picking your stores, so we don&apos;t ask again on this device
                        </li>
                      </>
                    )}
                  </ul>
                </div>
              )}
              {/* Ticket 441. */}
              {discoverCity && (
                <div>
                  <h3 className="font-subhead font-semibold text-brand-black mb-2">
                    Your City on Discover
                  </h3>
                  <p>
                    When you pick a city on Discover, or tap Use My Location there, we set one
                    first-party cookie so Discover keeps showing that city while you browse.
                  </p>
                  <ul className="list-disc list-inside space-y-1 pl-2 mt-2 text-sm">
                    <li>
                      <strong>bl_city</strong>: the city you picked, such as atlanta-ga, and nothing
                      else. Kept until you close your browser
                    </li>
                  </ul>
                </div>
              )}

              <div>
                <h3 className="font-subhead font-semibold text-brand-black mb-2">
                  Analytics (Privacy-Preserving, No Personal Tracking)
                </h3>
                <p>
                  We use Vercel Analytics and Vercel Speed Insights to understand how visitors
                  interact with the platform: for example, which pages are most visited, where
                  users encounter issues, and how quickly pages load. These tools are designed
                  without traditional tracking cookies: they do not set a persistent identifier
                  cookie, do not track you across sites, and do not build a personal behavioral
                  profile.
                </p>
                <p className="mt-2">
                  Data collected through Vercel Analytics is aggregated and cannot be used to
                  identify individual users.
                </p>
              </div>

              {/* Ticket 373. Moves the "Last updated" date (COOKIE_POLICY_UPDATE).
                  Privacy review: docs/blacqlist/compliance/visit-id-review.md */}
              <div>
                <h3 className="font-subhead font-semibold text-brand-black mb-2">
                  Page Visits (Our Own Count)
                </h3>
                <p>
                  To see which pages people reach and where they leave, your browser tells us
                  each page you open on The BLACQList, along with a random number for that browser
                  tab. We keep only the page&apos;s address, never what you searched or typed. The
                  page visit records do not include your account or your IP address, and we
                  delete them after 90 days. If your browser sends Global Privacy Control, we do
                  not record page visits.
                </p>
                <ul className="list-disc list-inside space-y-1 pl-2 mt-2 text-sm">
                  <li>
                    <strong>blacq_sid</strong>: the random number for this tab, kept in your
                    browser&apos;s session storage, not a cookie. It is also sent with taps on a
                    business page (such as Call, Share or a deal code) so we can count them.
                    Cleared when you close the tab
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="font-subhead font-semibold text-brand-black mb-2">
                  Error Tracking (Sentry)
                </h3>
                <p>
                  We use Sentry to detect and diagnose technical errors on the platform. Sentry
                  may set a session identifier to group related errors from the same session,
                  which helps our engineering team reproduce and fix issues. This session
                  identifier is not linked to your account or personal information.
                </p>
              </div>

              {isNext && (
                <div>
                  <h3 className="font-subhead font-semibold text-brand-black mb-2">
                    Bot Protection (Cloudflare Turnstile)
                  </h3>
                  {/* [VERIFY BEFORE POSTING] Whether Turnstile sets any cookie or local
                      storage item on our domains. If it does, name it here. */}
                  <p>
                    On some forms, Cloudflare Turnstile runs a quick check in your browser to tell
                    people from bots. Cloudflare uses what it collects only to run this check, as
                    described in its{' '}
                    <a
                      href="https://www.cloudflare.com/turnstile-privacy-policy/"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Cloudflare Turnstile privacy addendum (opens in new window)"
                      className="text-amber hover:underline"
                    >
                      Turnstile privacy addendum
                    </a>
                    .
                  </p>
                </div>
              )}
            </div>
          </section>

          <section id="what-we-dont-use" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">3. What We Do Not Use</h2>
            <p>We do not use:</p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>Advertising or retargeting cookies (no ad networks, no remarketing pixels)</li>
              <li>Third-party social media tracking pixels (no Facebook Pixel, no Twitter/X Pixel)</li>
              <li>Cookies that build personal behavioral profiles or track you across other websites</li>
              <li>Fingerprinting technologies intended to identify you without a cookie</li>
            </ul>
          </section>

          <section id="managing-cookies" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">4. Managing Cookies</h2>
            <p>
              You can control cookies through your browser settings. Most browsers allow you to
              view, block, or delete cookies. Common browsers and their cookie settings:
            </p>
            <ul className="list-disc list-inside space-y-1 pl-2 text-sm">
              <li>
                <a
                  href="https://support.google.com/chrome/answer/95647"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Chrome cookie settings (opens in new window)"
                  className="text-amber hover:underline"
                >
                  Google Chrome
                </a>
              </li>
              <li>
                <a
                  href="https://support.mozilla.org/en-US/kb/enhanced-tracking-protection-firefox-desktop"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Firefox cookie settings (opens in new window)"
                  className="text-amber hover:underline"
                >
                  Mozilla Firefox
                </a>
              </li>
              <li>
                <a
                  href="https://support.apple.com/en-us/guide/safari/sfri11471/mac"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Safari cookie settings (opens in new window)"
                  className="text-amber hover:underline"
                >
                  Safari
                </a>
              </li>
            </ul>
            <p className="mt-2">
              <strong>Please note:</strong> Blocking essential authentication cookies will prevent
              you from signing in to the platform. Anonymous browsing of public listings does not
              require any cookies.
            </p>
          </section>

          <section id="contact" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">5. Contact</h2>
            <p>
              Questions about our use of cookies or similar technologies:{' '}
              <a
                href="mailto:privacy@theblacqlist.com"
                className="text-brand-black underline underline-offset-2 hover:text-amber transition-colors"
              >
                privacy@theblacqlist.com
              </a>
            </p>
          </section>

          <div className="mt-16 pt-8 border-t border-gray-200 flex flex-col gap-3 sm:flex-row sm:gap-8">
            <Link href="/privacy" className="text-amber font-bold text-lg hover:underline">
              Read Our Privacy Policy →
            </Link>
            <Link href="/terms" className="text-amber font-bold text-lg hover:underline">
              Read Our Terms of Service →
            </Link>
          </div>
        </div>
      </Section>
    </>
  )
}
