import type { ReactNode } from 'react'
import Link from 'next/link'
import { Section } from '@/components/layout/section'
import { PageHeader } from '@/components/layout/page-header'
import {
  HABIT_EMAILS_UPDATE,
  IMPORT_UPDATE,
  importUpdateSubtitle,
  latestLabel,
  PRIVACY_PROVIDERS_UPDATE,
  type PolicyVersion,
} from '@/lib/legal/policyUpdate'
import { AGGREGATE_MIN_CONTRIBUTORS, AGGREGATE_MIN_TRANSACTIONS } from '@/lib/spend/aggregate-privacy'
import { TICKER_ROWS } from '@/lib/spend/collective-demo'

interface PrivacyPolicyProps {
  /** `current` is the June 30 text. `next` adds the October 2026 update (ticket 139). */
  version: PolicyVersion
  /** Shown under the title, for the "update coming" or "preview" note. */
  notice?: ReactNode
  /**
   * Meaning search is on (ticket 259, FEATURE_SEMANTIC_SEARCH). Adds the
   * Voyage AI paragraph and provider row, so the page names Voyage exactly
   * while we send it anything, and never before.
   */
  meaningSearch?: boolean
  /** The city pick on Discover is on (ticket 441, discoverForYouOn). Adds its line. */
  discoverCity?: boolean
  /**
   * The optional emails are on (ticket 361, FEATURE_HABITS). Adds their line, so
   * the page names them exactly while we can send them, and never before.
   */
  habitEmails?: boolean
  /**
   * The dated update (ticket 475, IMPORT_UPDATE): the fuller website import
   * (more pages, the product list, AI suggestions and kept finds), and the
   * wording fixes that ride with it. On at /privacy/upcoming, and on /privacy
   * from the update's date.
   */
  importUpdate?: boolean
}

// [Needs professional review] Everything inside an `isNext` block is the
// October 2026 update from docs/blacqlist/legal/ai-and-site-import-policy-update-2026-10.md.
// Counsel reviews it before the notice email goes out.
// [Needs professional review] So is everything behind `importUpdate`, from
// docs/blacqlist/legal/fuller-site-import-policy-update-2027-01.md, which also
// matches each sentence of the second legal review (ticket 491) to the code.
export function PrivacyPolicy({
  version,
  notice,
  meaningSearch = false,
  discoverCity = false,
  habitEmails = false,
  importUpdate = false,
}: PrivacyPolicyProps) {
  const isNext = version === 'next'
  // Each part moves the date on its own, so the title shows the newest one.
  const postedOn = latestLabel(
    PRIVACY_PROVIDERS_UPDATE.postedOnLabel,
    ...(importUpdate ? [IMPORT_UPDATE.postedOnLabel] : []),
    ...(habitEmails ? [HABIT_EMAILS_UPDATE.postedOnLabel] : [])
  )
  return (
    <>
      <Section variant="pale-lavender">
        <PageHeader
          title="Privacy Policy"
          subtitle={
            isNext && importUpdate
              ? importUpdateSubtitle(new Date(), postedOn)
              : isNext
                ? `Last updated: ${postedOn}`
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
              <li><a href="#who-we-are" className="text-amber hover:underline">Who We Are</a></li>
              <li><a href="#information-collected" className="text-amber hover:underline">Information We Collect</a></li>
              <li><a href="#how-we-use" className="text-amber hover:underline">How We Use Your Information</a></li>
              <li><a href="#receipt-data" className="text-amber hover:underline">Receipt and Spend Data</a></li>
              <li><a href="#information-sharing" className="text-amber hover:underline">Information Sharing</a></li>
              <li><a href="#third-party-services" className="text-amber hover:underline">Third-Party Services</a></li>
              <li><a href="#data-retention" className="text-amber hover:underline">Data Retention</a></li>
              <li><a href="#your-rights" className="text-amber hover:underline">Your Rights</a></li>
              <li><a href="#security" className="text-amber hover:underline">Security</a></li>
              <li><a href="#changes" className="text-amber hover:underline">Changes to This Policy</a></li>
              <li><a href="#contact" className="text-amber hover:underline">Contact Us</a></li>
            </ol>
          </nav>

          <section id="who-we-are" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">1. Who We Are</h2>
            <p>
              The BLACQList (&ldquo;we,&rdquo; &ldquo;our,&rdquo; or &ldquo;us&rdquo;) operates the
              platform at theblacqlist.com, {isNext ? (
                <>
                  a directory and discovery platform that centers Black-owned businesses across the
                  United States, along with Ally businesses that support them.
                </>
              ) : (
                <>a directory and discovery platform dedicated to Black-owned businesses across the United States.</>
              )}{' '}
              {importUpdate && 'The company that runs it is BLACQList, LLC. '}
              This Privacy Policy explains how we collect, use,
              disclose, and safeguard your information when you visit or use our platform. Questions
              about this policy can be directed to{' '}
              <a
                href="mailto:privacy@theblacqlist.com"
                className="text-brand-black underline underline-offset-2 hover:text-amber transition-colors"
              >
                privacy@theblacqlist.com
              </a>
              .
            </p>
          </section>

          <section id="information-collected" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">2. Information We Collect</h2>

            <h3 className="font-subhead font-semibold text-brand-black">Information You Provide Directly</h3>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>Account registration information (name, email address, password)</li>
              <li>Business listing information (business name, description, address, photos, hours, contact details) when you create or claim a listing</li>
              {/* Ticket 230. Founder, 2026-11-16: this line moved the "Last updated" date
                  (PRIVACY_PROVIDERS_UPDATE); the notice email is held (GATE-COMMS). */}
              <li>Your home city or town, if you choose one when you join. The list of US places we suggest from is our own, so what you type goes only to us. If you tap Use My Location, your browser rounds your location to about a kilometer before sending it, and we use it only to find the nearest town. We don&apos;t save your location</li>
              {/* Ticket 441. */}
              {discoverCity && (
                <li>The city you pick on Discover. We keep it in a cookie until you close your browser. If you have an account with no home city yet, a city you pick from the list is also saved as your home city. If you tap Use My Location there, your browser works out the nearest of our cities itself, and your location isn&apos;t sent to us</li>
              )}
              <li>Receipt and spend data when you submit receipts through the community spend feature</li>
              <li>Reviews and community content you submit</li>
              {/* Ticket 242. Founder approved 2026-11-21; moved the "Last updated" date. */}
              {isNext && (
                <li>If a business asks for help writing a reply to your review, the words and star rating of your review (not your name) are sent to Anthropic to suggest that reply. Nothing is posted until the business owner reads it and posts it</li>
              )}
              <li>Communications you send to us through email or support channels</li>
            </ul>

            {isNext && (
              <>
                <h3 className="font-subhead font-semibold text-brand-black mt-4">Information from a Website You Give Us</h3>
                <p>
                  If you own a business and give us a link to your business website or link-in-bio
                  page, {importUpdate ? (
                    <>
                      we read public pages on that site. We look for things you&apos;ve already
                      published there, like your business name, description, phone number, email,
                      address, hours, social links, photos, services, prices, questions and
                      answers, and product names.
                    </>
                  ) : (
                    <>
                      we read that public page when you ask. We look for things you&apos;ve already
                      published there, like your business name, description, phone number, email,
                      address, hours, social links, and photos.
                    </>
                  )}{' '}
                  See{' '}
                  <a href="#bringing-in-your-website" className="text-amber hover:underline">
                    &ldquo;Bringing in your website&rdquo;
                  </a>{' '}
                  in Section 3.
                </p>

                {/* Ticket 491, live on posting: things we already collect that this
                    page didn't name. */}
                <h3 className="font-subhead font-semibold text-brand-black mt-4">What You Send When You Use a Feature</h3>
                <p>Some features need more details. We collect these only when you use them:</p>
                <ul className="list-disc list-inside space-y-2 pl-2">
                  <li><strong>Who owns a business:</strong> When you add a page, we record it as Black-owned unless you list it as an Ally. On a creator page, listing as an Ally Creator tells us you aren&apos;t Black. We show only the Ally label. We don&apos;t use your answer to set prices, decide who can buy a plan, or order search results. We don&apos;t use software to guess anyone&apos;s race or ethnicity, and we don&apos;t ask for it when you create an account. If we set up a page from public information or a suggestion, its ownership details come from there</li>
                  <li><strong>Ownership tags:</strong> Tags you choose for a page, like woman-owned, veteran-owned, LGBTQ+-owned or faith-based. These are public</li>
                  <li><strong>Creator pages:</strong> The kind of content you make, your platforms and links, the audience size you choose, and whether you&apos;re open to brand deals. These are public</li>
                  <li><strong>Claiming or verifying a business:</strong> Your email address, phone number, role and notes, and any document you send to show the business is yours. Our team uses these to check your request, and we don&apos;t publish them</li>
                  <li><strong>Booking requests:</strong> Your name, email address and phone number, the service, date and time you want, how many people are coming, and your note</li>
                  <li><strong>Messages:</strong> What you and a business write to each other, and when</li>
                  <li><strong>Paid plans:</strong> Your plan, its status and renewal dates, and Stripe&apos;s reference numbers for you. Stripe collects your card details, and we don&apos;t store them</li>
                  <li><strong>Our mailing list:</strong> Your email address, where you signed up, and the date</li>
                  <li><strong>Reports:</strong> What you tell us when you report content or a problem. A problem report also includes the page you were on and your browser type. We also keep a record of what our team decides, including any limit or ban on an account</li>
                </ul>
              </>
            )}

            <h3 className="font-subhead font-semibold text-brand-black mt-4">Information Collected Automatically</h3>
            <p>When you use the platform, we automatically collect:</p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>Log data (browser type, operating system, referring URLs, pages visited, time and date of your visit). Your IP address is used transiently to deliver and secure the service and, where recorded for analytics, is stored only in irreversible hashed form. We do not retain your raw IP address</li>
              {/* Ticket 475, live on posting. The old line said this was stored "in anonymized
                  form"; analytics_events keeps the account of a signed-in visitor. The search line
                  is lib/search/zeroResultLog.ts, and page visits match the Cookie Policy. Ticket
                  491 split the two kinds of record and says where they meet: lib/analytics/client.ts
                  sends the tab number with every event, and the route adds the account. */}
              {isNext ? (
                <>
                  <li><strong>Account activity:</strong> Which business pages you view and save, and your taps on buttons like Call or Website. If you&apos;re signed in, we link these to your account to run features like recently viewed and your recommendations. We show business owners totals, not who you are. If you delete your account, we remove that link</li>
                  <li><strong>Searches that find few or no results:</strong> The words you searched, the city and the category, without your account, IP address or exact location. We don&apos;t save a search that looks like an email address or a phone number. We delete these after 90 days</li>
                  <li><strong>Site analytics:</strong> A separate record of each page you open, with a random number for that browser tab. These records don&apos;t include your account or IP address, and we delete them after 90 days. If your browser sends Global Privacy Control, we don&apos;t make them</li>
                  <li><strong>Where the two meet:</strong> Taps on business pages and some other buttons carry that random number too. If you&apos;re signed in, a tap can hold both your account and the number, so for up to 90 days the two kinds of record could be matched. Global Privacy Control stops the site analytics records. It doesn&apos;t stop account activity</li>
                </>
              ) : (
                <li>Usage data (search queries, listings viewed, saves, clicks on calls-to-action), stored in anonymized form</li>
              )}
              <li>Device information (device type, screen resolution)</li>
              {/* Tickets 234 and 485. Moves the "Last updated" date (PRIVACY_PROVIDERS_UPDATE). */}
              <li>When you create an account, claim a page or add a business, where you came from: the campaign tags in the link you followed to our site (utm_source, utm_medium, utm_campaign and utm_content) and the name of the website that sent you, such as instagram.com, but not the full address of that page. We keep this with your account, claim or page to learn which outreach brings people in, and we never use it for advertising</li>
              <li>Session authentication tokens managed through cookies (see our <Link href="/cookies" className="text-brand-black underline underline-offset-2 hover:text-amber transition-colors">Cookie Policy</Link>)</li>
            </ul>
          </section>

          <section id="how-we-use" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">3. How We Use Your Information</h2>
            <p>We use the information we collect to:</p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>Create and maintain your account and business listings</li>
              {isNext && (
                <>
                  <li>
                    {importUpdate
                      ? 'Suggest details for your business page from the public website you give us'
                      : 'Fill in your business page draft from a public web page you point us to, when you ask'}
                  </li>
                  <li>
                    Offer optional AI writing help to business owners (see{' '}
                    <a href="#ai-writing-help" className="text-amber hover:underline">&ldquo;AI writing help&rdquo;</a>{' '}
                    below)
                  </li>
                  <li>
                    Answer a business owner&apos;s questions about their own page and draft text
                    for it, when they ask Cue on their dashboard (see{' '}
                    <a href="#owner-cue" className="text-amber hover:underline">&ldquo;Cue on your dashboard&rdquo;</a>{' '}
                    below)
                  </li>
                  <li>
                    Read a receipt photo for you, only when you tick &ldquo;Read my receipt for
                    me&rdquo; (see{' '}
                    <a href="#receipt-reading" className="text-amber hover:underline">&ldquo;Reading your receipt&rdquo;</a>{' '}
                    below)
                  </li>
                </>
              )}
              <li>Process and verify business claim submissions</li>
              <li>Display business listing content to visitors searching the platform</li>
              {importUpdate ? (
                <>
                  <li>Send you emails about your account and what you do here (such as confirming your email, resetting your password, claim and verification decisions, reviews, receipts, booking requests, payments, account standing, and changes to our policies)</li>
                  <li>Generate aggregated community spend data for public display on The Collective</li>
                </>
              ) : (
                <>
                  <li>Send transactional emails you have requested (account verification, claim status updates, password reset)</li>
                  <li>Generate aggregated community spend data for public display on the Circulation Map</li>
                </>
              )}
              {isNext && (
                <li>
                  Send you news and offers, if you join our mailing list (see{' '}
                  <a href="#marketing-emails" className="text-amber hover:underline">&ldquo;Marketing emails&rdquo;</a>{' '}
                  below)
                </li>
              )}
              {habitEmails && (
                <li>Send you optional emails you turn on, like the Weekly Edit, a weekly note about your business, new posts from places you saved, replies from a business, and plan reminders. They&apos;re off until you turn them on, and every one has an unsubscribe link</li>
              )}
              {isNext ? (
                <li>Show business owners how their page is doing, as totals (page views, saves, and taps on buttons)</li>
              ) : (
                <li>Provide analytics to business owners about their listing performance (page views, saves, CTA clicks, all anonymized at the user level)</li>
              )}
              <li>Detect, investigate, and prevent fraudulent or unauthorized activity</li>
              <li>Improve platform performance and features</li>
              <li>Comply with applicable legal obligations</li>
            </ul>
            <p>
              We do not use your information for behavioral advertising, sell your data to data brokers,
              or share your information with third parties for their own marketing purposes.
            </p>

            {isNext && (
              <>
                {/* Ticket 491. launch_subscribers holds the list. No code sends to it yet, so the
                    unsubscribe link is a promise every future send has to keep. */}
                <h3 id="marketing-emails" className="font-subhead font-semibold text-brand-black mt-6 scroll-mt-24">
                  Marketing Emails
                </h3>
                <p>
                  If you join our mailing list or ask for updates, we may send you newsletters,
                  business recommendations, news about features, offers, and other information about
                  The BLACQList. You can unsubscribe with the link in any marketing email. We&apos;ll
                  still send emails you need about your account, security, billing or service.
                </p>

                <h3 id="bringing-in-your-website" className="font-subhead font-semibold text-brand-black mt-6 scroll-mt-24">
                  Bringing in Your Website (Business Owners Only)
                </h3>
                {importUpdate ? (
                  <>
                    <p>
                      When you add or manage a business page, you can give us a link to your business
                      website or link-in-bio page instead of typing everything.
                    </p>
                    <p>
                      <strong>What we read:</strong> the public page you give us, up to four more
                      public pages on the same site (like your services, menu, hours, or FAQ page),
                      and your store&apos;s public product list if it&apos;s a Shopify store. Nothing
                      goes on your page until you pick it.
                    </p>
                    <p>
                      <strong>When we read it:</strong> when you ask. We also read it when you open
                      your page editor or page setup, if your page has a website but no services yet,
                      so we can show you the services we find. Your browser remembers what we found
                      for a week, so we usually don&apos;t read your site again in that time. This
                      stops once your page has a service.
                    </p>
                    <p>
                      <strong>How AI helps:</strong> we send words from those pages, and your
                      store&apos;s product names and types, to Anthropic so its AI can suggest
                      details for your page. See{' '}
                      <a href="#ai-writing-help" className="text-amber hover:underline">&ldquo;AI writing help&rdquo;</a>{' '}
                      below.
                    </p>
                    <p>
                      <strong>What we keep for later:</strong> if you save an import and we found
                      something your plan can&apos;t show yet (extra photos, social links, questions
                      and answers, or the full version of your About section), we keep it with your
                      page so you can add it after you upgrade. For photos, we keep only the link and
                      description, not the photo. What we keep isn&apos;t shown to the public. We
                      delete it when you add it to your page, when you choose
                      &ldquo;Don&apos;t Keep These&rdquo; in your page editor, or when you delete your
                      account.
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      When you add a business, you can give us a link to your business website or
                      link-in-bio page instead of typing everything.
                    </p>
                    <p>
                      We read the public page you give us once, when you ask. Nothing is copied that you
                      don&apos;t pick.
                    </p>
                  </>
                )}
                <ul className="list-disc list-inside space-y-1 pl-2">
                  <li>
                    {importUpdate
                      ? 'We read these pages the way a visitor’s browser would. We follow the site’s robots.txt rules, we don’t log in, and we don’t use cookies.'
                      : 'We read the page the way a visitor’s browser would. We follow the site’s robots.txt rules, we don’t log in, and we don’t use cookies.'}
                  </li>
                  <li>What we find shows up in your draft so you can check it, change it, or remove it. Only what you save becomes part of your page.</li>
                  <li>Photos are copied to our storage only if you pick them. Before we save a photo, we remove its location data (like GPS) and other hidden details stored in the file.</li>
                  <li>We note which website a page was set up from, so our team can spot a page set up from someone else&apos;s site.</li>
                  <li>{importUpdate ? 'We don’t keep a copy of the web pages themselves.' : 'We don’t keep a copy of the web page itself.'}</li>
                </ul>

                <h3 id="ai-writing-help" className="font-subhead font-semibold text-brand-black mt-6 scroll-mt-24">
                  AI Writing Help (Business Owners Only)
                </h3>
                <p>
                  If you use our writing help when you set up or manage a business page, we send some
                  of your business information to Anthropic, the company that makes the Claude AI
                  model, so it can suggest drafts. Drafts can include a tagline, an About section, a
                  search title and description, and a category for your business. It can also
                  suggest a reply to a review on your page, a Happening Now post, or a description
                  for a product, service, event or job.{' '}
                  {importUpdate && (
                    <>
                      When we read your website, it can also suggest services and prices, questions
                      and answers, hours, the year you were founded, and a price range.
                    </>
                  )}
                </p>
                <p>
                  <strong>What we send:</strong> your business name, your city, category names, and
                  the words you type or bring in from your website to describe your business. Before
                  we send those words, we cut them to a set length and take out anything that looks
                  like an email address, a phone number, or a street address, along with your name.
                  If your name is part of your business name, it stays in the business name. Our
                  filter can miss things, so leave out anything you don&apos;t want shared. For a page that&apos;s already live, the writing help can also use your current
                  tagline and About text, and simple totals like how many people viewed your page in
                  the last 30 days. It never gets anything about who those people are. If you ask for
                  help replying to a review, we also send that review&apos;s star rating, title and
                  words. We never send who wrote it.
                </p>
                <p>
                  <strong>What we never add:</strong> we don&apos;t attach your account name, your email
                  address, your phone number, your street address, your password or login details, or
                  your receipts to what we send.
                </p>
                <p>
                  <strong>You decide what&apos;s used.</strong> Nothing an AI writes goes on your page
                  until you choose to use it. You can edit a draft, ask for another, or skip it. AI
                  drafts can be wrong, so read them before you use them.
                </p>
                <p>
                  {/* The training and 30-day lines are Anthropic's standard commercial terms and
                      its privacy center (articles 7996866 and 7996868), read 2026-12-23. They
                      assume we have no separate agreement. Check them again if either changes. */}
                  <strong>What Anthropic does with it:</strong> Anthropic handles this information for
                  us as a service provider, under a contract that limits what it can do with it. Its
                  terms say it may not use what we send to train its AI models. It says it normally
                  deletes what we send, and what its AI sends back, within 30 days. It can keep some
                  of it longer, for example when the law requires it or to look into misuse. This is
                  separate from what we keep ourselves. You can read{' '}
                  <a
                    href="https://www.anthropic.com/legal/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Anthropic's privacy policy (opens in new window)"
                    className="text-amber hover:underline"
                  >
                    Anthropic&apos;s privacy policy
                  </a>
                  .
                </p>
                <p>
                  <strong>What we keep:</strong> a record that a draft was requested (which tool, when,
                  and how much text, by count only). We don&apos;t keep the text we send. Drafts you
                  don&apos;t use during page setup aren&apos;t saved. Suggestions on your owner
                  dashboard are saved to your account so you can review them, stop working after 7
                  days, and are deleted if the listing is deleted.
                </p>
                <p>
                  <strong>It&apos;s optional.</strong> You can set up and run your page without it.
                </p>
                <p id="cue" className="scroll-mt-24">
                  <strong>The home page guide and Cue, our AI assistant.</strong> If you type what
                  you need into the guide on our home page, or ask Cue (the Ask Cue button on our
                  pages), we send those words to Anthropic so its AI can search our listings and write
                  Cue&apos;s reply in its own words. Cue only looks up what anyone can already see on
                  our site (such as businesses, cities, categories, ratings and hours). Every business
                  card Cue shows comes from those results, and we check that its reply doesn&apos;t name
                  a business on our site that it didn&apos;t find. As the reply is written, we take out any
                  links, email addresses and phone numbers, and we check it again before it&apos;s
                  done. AI can still get things wrong, so check the details on the business&apos;s
                  page. With Cue, we also send your last few messages and Cue&apos;s replies, so a
                  follow-up like &ldquo;what about DJs?&rdquo; makes sense. Before we send anything,
                  we take out anything that looks like an email address, a phone number, a street
                  address, or a link. Our filter can miss things, so leave out anything you
                  don&apos;t want shared. Cue also knows which public page you&apos;re on. We send the
                  page&apos;s address, and we look up only what that page already shows anyone (for a
                  business page: its name, kind of business, city, rating, and which details it lists),
                  so Cue can help on that page. On a search results page, that includes the words you
                  searched for. If you name a place we don&apos;t cover yet, we may look up just that
                  place name on OpenStreetMap to find our nearest city. We keep that lookup for up to
                  a week so we don&apos;t ask twice. It holds only the place name, not who asked. Your conversation stays in
                  your browser tab and clears when you close the tab or tap Clear chat. We don&apos;t
                  save what you type or what Cue writes back, and we don&apos;t link it to you or your
                  account. We only keep a record that the guide or Cue was used (when, whether it
                  worked, and how much AI it used). Anthropic may keep what we send it for a time, as
                  described above under &ldquo;AI writing help.&rdquo; If you tap Near me or ask for something near you,
                  your browser rounds your location to about a city block before sending it, and we
                  use it only to find and sort results near you. If you send another message right
                  after a Near me answer, we ask your browser for your location again for that
                  message. We
                  don&apos;t send your location to Anthropic and we don&apos;t save it. If you&apos;d
                  rather not use AI, our{' '}
                  <Link href="/search" className="text-brand-black underline underline-offset-2 hover:text-amber transition-colors">
                    Search page
                  </Link>{' '}
                  works without it.
                </p>

                {/* [Needs professional review] Meaning search (tickets 259, 260). Shown
                    only while FEATURE_SEMANTIC_SEARCH is on. Founder OK'd the wording
                    2026-11-21 and opted out of Voyage data training in its dashboard. Ticket
                    491: the founder checked again 2026-12-24 that it says Opted Out, which Voyage's
                    documents call zero-day retention. Take the last sentence out if that changes. */}
                {meaningSearch && (
                  <p id="meaning-search" className="scroll-mt-24">
                    <strong>Finding businesses by meaning.</strong> So that a search like
                    &ldquo;bathroom products&rdquo; can find a soap maker even when the words
                    don&apos;t match, we use Voyage AI to turn text into numbers that capture what it
                    means. We send Voyage the public text of each business page (its name, tagline,
                    category, description, service area, city and tags), which anyone can already
                    see on our site. When Cue or our quick answer looks for businesses related to what
                    you searched, we send Voyage the words you searched so it can help us find
                    results. We don&apos;t attach your account, your device&apos;s location or your IP
                    address. But anything you type in your search can be part of what we send, so
                    please leave out sensitive personal information. We keep the numbers for business
                    pages so we don&apos;t have to ask again; we don&apos;t keep the ones made from
                    what you searched beyond a short time in our server&apos;s memory. Voyage handles
                    this text for us as a service provider. We&apos;ve set our Voyage account so the
                    text we send isn&apos;t kept after it&apos;s processed or used to train its AI
                    models.
                  </p>
                )}

                {/* [Needs professional review] Owner Cue (ticket 203).
                    docs/blacqlist/legal/owner-cue-policy-update-2026-11.md */}
                <h3 id="owner-cue" className="font-subhead font-semibold text-brand-black mt-6 scroll-mt-24">
                  Cue on Your Dashboard (Business Owners Only)
                </h3>
                <p>
                  If you own a page, you can ask Cue questions from your dashboard (the Ask Cue
                  button in the corner). Cue answers how-to questions, looks at your page and
                  suggests what to add, and can write a draft for you. To do that, we send your
                  message to Anthropic, along with some facts about your own pages.
                </p>
                <p>
                  <strong>What we send:</strong>
                </p>
                <ul className="list-disc list-inside space-y-1 pl-2">
                  <li>Your message, and your last few messages and Cue&apos;s replies in the same chat, so a follow-up makes sense.</li>
                  <li>The names, kind, plan and status of the pages you own.</li>
                  <li>When Cue looks at a page: its city and category, its tagline, up to 500 characters of its About text, how many photos, services and days of hours it has, its main button type, and which parts of the page are still missing.</li>
                </ul>
                <p>
                  Before we send your messages or your page text, we take out anything that looks
                  like an email address, a phone number, a street address, or a link, along with
                  your name. If your name is part of a page&apos;s name, it stays in the page name.
                  Our filter can miss things, so leave out anything you don&apos;t want shared.
                </p>
                <p>
                  <strong>What Cue never sees:</strong> your messages with customers, who viewed or
                  saved your page, your receipts, your payment details, or another owner&apos;s
                  pages.
                </p>
                <p>
                  <strong>You decide what&apos;s used.</strong> Cue never changes your page by
                  itself. A draft from Cue (an About section, or a search title or description) uses
                  the AI writing help above, counts toward that page&apos;s monthly drafts, and is
                  kept the same way as other suggestions on your dashboard. It goes on your page only
                  if you choose Use this and confirm. AI can get things wrong, so check what Cue says
                  and read a draft before you use it.
                </p>
                <p>
                  <strong>What we keep:</strong> your chat stays in your browser tab and clears when
                  you close the tab or tap Clear chat. We don&apos;t save what you type or what Cue
                  writes back. We keep a record that you used Cue (when, whether it worked, and how
                  much AI it used), linked to your account so we can limit how many messages each
                  owner sends. Anthropic handles your messages for us as a service provider, under
                  the same contract described above under &ldquo;AI writing help,&rdquo; and may keep
                  them for a time as described there.
                </p>
                <p>
                  <strong>It&apos;s optional.</strong> You can manage your pages without it.
                </p>

                {/* [Needs professional review] Receipt reading (ticket 163). Merge only
                    after counsel review, together with switching FEATURE_RECEIPT_READ on.
                    docs/blacqlist/legal/receipt-reading-policy-update-2026-11.md */}
                <h3 id="receipt-reading" className="font-subhead font-semibold text-brand-black mt-6 scroll-mt-24">
                  Reading Your Receipt (Only If You Ask)
                </h3>
                <p>
                  When you add a receipt, you can tick &ldquo;Read my receipt for me.&rdquo; The box
                  starts unticked. Only if you tick it, we send that receipt photo to Anthropic so it
                  can read the business name, the total and the date, and fill them in for you. If
                  you don&apos;t tick it, the photo isn&apos;t sent to Anthropic.
                </p>
                <p>
                  <strong>What we send:</strong> the receipt photo, made smaller, with its location
                  data (like GPS) and other hidden details in the file taken out. A receipt can show
                  other things, like a card&apos;s last four digits or a cashier&apos;s name, and
                  those are part of the photo we send. We don&apos;t attach your name, your email
                  address or your account details.
                </p>
                <p>
                  <strong>What comes back:</strong> the business name, total and date fill in your
                  form, marked &ldquo;From your photo&rdquo;, and you can change any of them before
                  you add the receipt. We may also use a phone number or ZIP code printed on the
                  receipt to find the business in our listings. We don&apos;t show those to you or
                  save them. A read can be wrong, so check each field.
                </p>
                <p>
                  <strong>What we keep:</strong> a record that a read was asked for (when, by which
                  account, and whether it worked), so we can limit how many reads each person gets.
                  We don&apos;t keep what Anthropic read. The receipt itself is kept the same way
                  as any receipt you add (see{' '}
                  <a href="#receipt-data" className="text-amber hover:underline">Section 4</a>).
                </p>
                <p>
                  <strong>It&apos;s optional.</strong> You can always type the details in yourself.
                  Anthropic handles the photo for us as a service provider, under the same contract
                  described above under &ldquo;AI writing help,&rdquo; and may keep it for a time as
                  described there.
                </p>
              </>
            )}
          </section>

          {/* [Needs professional review] The aggregation opt-out described in this
              section and in the §8 rights list was corrected (founder decision
              2026-08-17, merged 2026-10-19). Both previously promised an
              account-settings opt-out available "at any time"; the product
              provides a per-receipt choice that locks when a reviewer approves the
              receipt (lib/actions/spend/updateReceiptSubmission.ts). A stated data
              right that is narrower than it was is a change counsel should see,
              particularly against CCPA/GDPR erasure expectations.
              tests/opt-out-copy.test.ts pins this wording to the guard that
              enforces it. */}
          <section id="receipt-data" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">4. Receipt and Spend Data</h2>
            <p>
              Receipt uploads are stored privately and are never displayed publicly or shared with third parties
              beyond what is required for our platform to operate. We use receipt data solely to:
            </p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>Verify the transaction and match it to a listed business</li>
              {isNext && (
                <li>
                  Read the business, total and date off your photo, only when you ask (see{' '}
                  <a href="#receipt-reading" className="text-amber hover:underline">&ldquo;Reading your receipt&rdquo;</a>)
                </li>
              )}
              <li>Generate aggregated community spend totals (e.g., &ldquo;$X tracked through the community this month&rdquo;)</li>
              <li>Display personal spend summaries to you in your account</li>
            </ul>
            {/* [Needs professional review] Ticket 183: the business a receipt is
                for verifies it. The upcoming wording below must be live before
                FEATURE_OWNER_RECEIPT_REVIEW opens (GATE-PUBLISH); until then the
                live sentence stays true because admins review every receipt. */}
            {isNext ? (
              <>
                {/* Ticket 475, live on posting. This said public totals "cannot be traced back
                    to any individual". The counting rules are lib/spend/aggregate-privacy.ts and
                    must match /flow-map/methodology, section 5. The number of newest receipts is
                    TICKER_ROWS, the length of the Latest list. */}
                <p>
                  Your receipt, its amount and your name are not shown publicly. They are visible to
                  you, to our team, and, to check your purchase, to the business you bought from.
                </p>
                {/* Ticket 491. lib/spend/owner-receipts.ts is what the business sees. The photo is
                    whatever was printed, so this can't say "never". */}
                <p>
                  <strong>What the business sees:</strong> your receipt photo, the amount, the date,
                  and your first name and last initial, only while the receipt is waiting to be
                  verified. We may also email the business that a receipt is waiting, with your first
                  name and last initial, but not the amount or the photo. We don&apos;t separately
                  give the business your account email address or the receipts you add for other
                  businesses. But anything printed on the receipt may be visible in the photo.
                </p>
                <p>
                  <strong>How long we keep the photo:</strong> we delete it 12 months after the
                  receipt is reviewed, or when you delete your account, whichever comes first.
                </p>
                <p>
                  <strong>What we show publicly:</strong> totals.{' '}
                  {/* Ticket 493 makes the five-people rule true, before the date. */}
                  {importUpdate ? (
                    <>
                      A business or city gets a dollar total only once {AGGREGATE_MIN_TRANSACTIONS} or
                      more separate purchases, made by {AGGREGATE_MIN_CONTRIBUTORS} or more different people,
                      are behind it.
                      Community totals wait for the same. The Collective also shows a business, and
                      the lines that connect it to others, from its first counted receipt, but with
                      no amount. Once a business has enough receipts and people for a total, it can
                      also be named in the list of the newest counted receipts, up to {TICKER_ROWS} at
                      a time, with the day each was counted.
                    </>
                  ) : (
                    <>
                      A business or city gets a dollar total only once {AGGREGATE_MIN_TRANSACTIONS} or
                      more separate purchases are behind it, and community totals wait for{' '}
                      {AGGREGATE_MIN_TRANSACTIONS} or more receipts too. The Collective also shows
                      which businesses have at least one counted receipt, and it names the businesses
                      behind the newest counted receipts, up to {TICKER_ROWS} at a time, and the day
                      each was counted.
                    </>
                  )}{' '}
                  We never show the amount on
                  a single receipt or who added it.
                </p>
                <p>
                  <strong>What totals can still reveal:</strong> someone who watches a total change,
                  or compares one total with another, could sometimes work out the amount of a single
                  receipt. The record we count carries no account. Until you delete your account, we
                  can still match it to your receipt. See{' '}
                  <Link href="/flow-map/methodology" className="text-brand-black underline underline-offset-2 hover:text-amber transition-colors">
                    How We Count Community Spend
                  </Link>
                  .
                </p>
                <p>
                  After you upload a receipt you may choose to make a support post to share on social
                  media. The post never includes your receipt or the amount. If you add a photo, it is
                  combined into the post on your own device and is not uploaded to or stored by us. What
                  you post, and where, is your choice.
                </p>
              </>
            ) : (
              <p>
                Individual receipt data (amounts, dates, specific businesses visited) is visible only to you.
                Aggregated data shown publicly contains no personally identifiable information and cannot be
                traced back to any individual.
              </p>
            )}
            <p>
              The choice about community aggregation belongs to each receipt individually. You make it
              when you submit the receipt, and you may change it from Account &rarr; Receipts for as long
              as that receipt is still awaiting review. Once a reviewer approves a receipt, its choice is
              fixed, because the amount has by then been included in the totals.
            </p>
            <p>
              There is no account-wide setting, and no automated way to withdraw spend that has already
              been counted. If you need spend removed after approval, contact us at{' '}
              <a
                href="mailto:privacy@theblacqlist.com"
                className="text-brand-black underline underline-offset-2 hover:text-amber transition-colors"
              >
                privacy@theblacqlist.com
              </a>{' '}
              and we will process the request by hand.
            </p>
          </section>

          <section id="information-sharing" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">5. Information Sharing</h2>
            <p>
              <strong>We do not sell your personal information.</strong> We share information only in
              the following circumstances:
            </p>
            <ul className="list-disc list-inside space-y-2 pl-2">
              <li>
                <strong>Service providers:</strong> We share information with companies that help us
                operate the platform (see Section 6 for the full list). These providers access your
                information only to perform services on our behalf and are contractually obligated to
                protect it.
              </li>
              <li>
                <strong>Business listing content you make public:</strong> When you create a listing,
                the business name, description, address, photos, hours, and contact information you
                submit are displayed publicly on the platform and may be indexed by search engines.
                This is the intended purpose of a business listing.
                {importUpdate && (
                  <>
                    {' '}
                    The same goes for anything else you make public, like a creator page, posts,
                    events, products and replies to reviews. We set up some business pages from
                    public information or community suggestions before an owner joins. If one is
                    about your business, you can claim it, or email us at privacy@theblacqlist.com to
                    correct or remove it.
                  </>
                )}
              </li>
              {importUpdate && (
                <li>
                  <strong>Receipts you add:</strong> While your receipt waits for review, the business
                  you bought from can see the photo, the amount, the date, and your first name and
                  last initial. The photo shows whatever is printed on it. You can cover private
                  details we don&apos;t need, like a card number, but leave the business, the date and
                  the total showing. We may also email the owner that a receipt is waiting, with your
                  first name and last initial, but not the amount or the photo.
                </li>
              )}
              {isNext && (
                <li>
                  <strong>Booking requests and messages:</strong> These go to the business you send
                  them to. If someone reports a message, our team can see it and a few messages
                  before and after it.
                </li>
              )}
              {/* Founder, 2026-11-19: review authors show as first name + last initial
                  (review_author_names, 20261129000000). This line moved the "Last updated"
                  date (PRIVACY_PROVIDERS_UPDATE). */}
              <li>
                <strong>Reviews you post:</strong> A published review shows your rating and what
                you wrote, under your first name and last initial from your Display Name (for
                example, &ldquo;Jasmine R.&rdquo;). If you haven&apos;t set a Display Name, it shows
                &ldquo;A Customer&rdquo;. We never show your last name or email address on a review.
              </li>
              <li>
                <strong>Legal compliance:</strong> We may disclose information when required by law,
                court order, or government request, or when we believe disclosure is necessary to
                protect the rights, property, or safety of The BLACQList, our users, or the public.
              </li>
              <li>
                <strong>Business transfers:</strong> If The BLACQList is acquired, merged, or its
                assets are transferred, user information may be transferred as part of that transaction.
                We will notify registered users by email of any such change in ownership.
              </li>
            </ul>
          </section>

          <section id="third-party-services" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">6. Third-Party Services</h2>
            <p>
              We use the following third-party services to operate the platform. Each processes data
              according to their own privacy policies, which we link below.
            </p>
            <div className="overflow-x-auto mt-4">
              <table className="w-full text-sm border-collapse">
                <caption className="sr-only">Third-party services used by The BLACQList</caption>
                <thead>
                  <tr>
                    <th scope="col" className="bg-brand-black text-white p-3 text-left">Service</th>
                    <th scope="col" className="bg-brand-black text-white p-3 text-left">Purpose</th>
                    <th scope="col" className="bg-brand-black text-white p-3 text-left">Privacy Policy</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border-b border-gray-200 p-3">Supabase</td>
                    <td className="border-b border-gray-200 p-3">Database and authentication</td>
                    <td className="border-b border-gray-200 p-3">
                      <a
                        href="https://supabase.com/privacy"
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Supabase privacy policy (opens in new window)"
                        className="text-amber hover:underline"
                      >
                        supabase.com/privacy
                      </a>
                    </td>
                  </tr>
                  <tr>
                    <td className="border-b border-gray-200 p-3">Vercel</td>
                    <td className="border-b border-gray-200 p-3">
                      {isNext
                        ? 'Hosting, CDN, and privacy-friendly page analytics (Vercel Analytics and Speed Insights)'
                        : 'Hosting and CDN'}
                    </td>
                    <td className="border-b border-gray-200 p-3">
                      <a
                        href="https://vercel.com/legal/privacy-policy"
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Vercel privacy policy (opens in new window)"
                        className="text-amber hover:underline"
                      >
                        vercel.com/legal/privacy-policy
                      </a>
                    </td>
                  </tr>
                  <tr>
                    <td className="border-b border-gray-200 p-3">Resend</td>
                    <td className="border-b border-gray-200 p-3">
                      {isNext
                        ? 'Delivers our emails, like account, claim, review, receipt, booking and billing messages, policy notices, and marketing emails if you sign up for them'
                        : 'Transactional email delivery'}
                      {habitEmails && ', and the optional emails you turn on'}
                    </td>
                    <td className="border-b border-gray-200 p-3">
                      <a
                        href="https://resend.com/legal/privacy-policy"
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Resend privacy policy (opens in new window)"
                        className="text-amber hover:underline"
                      >
                        resend.com/legal/privacy-policy
                      </a>
                    </td>
                  </tr>
                  <tr>
                    <td className="border-b border-gray-200 p-3">Sentry</td>
                    <td className="border-b border-gray-200 p-3">Error monitoring</td>
                    <td className="border-b border-gray-200 p-3">
                      <a
                        href="https://sentry.io/privacy/"
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Sentry privacy policy (opens in new window)"
                        className="text-amber hover:underline"
                      >
                        sentry.io/privacy
                      </a>
                    </td>
                  </tr>
                  <tr className={isNext ? 'border-b border-gray-200' : undefined}>
                    <td className="p-3">Stripe</td>
                    <td className="p-3">
                      {importUpdate
                        ? 'Payment processing for paid plans'
                        : 'Payment processing, used when paid features become available'}
                    </td>
                    <td className="p-3">
                      <a
                        href="https://stripe.com/privacy"
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Stripe privacy policy (opens in new window)"
                        className="text-amber hover:underline"
                      >
                        stripe.com/privacy
                      </a>
                    </td>
                  </tr>
                  {isNext && (
                    <>
                      <tr>
                        <td className="border-b border-gray-200 p-3">Anthropic</td>
                        <td className="border-b border-gray-200 p-3">Optional AI writing help for business owners, including replies to reviews (drafts you choose whether to use), {importUpdate && 'suggestions for a business page from the words on the owner’s website, '}the home page guide and Cue, our AI assistant, that search our listings for what a visitor types and write a reply from what they find, and Cue on the owner dashboard, which answers a business owner&apos;s questions about their own pages. Also reads a receipt photo when a shopper asks it to. We don&apos;t save these conversations or what is read from a receipt. Section 3 explains that, and how long Anthropic may keep what we send</td>
                        <td className="border-b border-gray-200 p-3">
                          <a
                            href="https://www.anthropic.com/legal/privacy"
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Anthropic privacy policy (opens in new window)"
                            className="text-amber hover:underline"
                          >
                            anthropic.com/legal/privacy
                          </a>
                        </td>
                      </tr>
                      <tr>
                        <td className="border-b border-gray-200 p-3">OpenStreetMap (Nominatim)</td>
                        <td className="border-b border-gray-200 p-3">Puts business addresses on the map, finds the place name or ZIP code you type into the map search, and helps Cue find our nearest city to a place you name. It gets only the address, the words you typed, or the place name, sent from our server</td>
                        <td className="border-b border-gray-200 p-3">
                          <a
                            href="https://osmfoundation.org/wiki/Privacy_Policy"
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="OpenStreetMap Foundation privacy policy (opens in new window)"
                            className="text-amber hover:underline"
                          >
                            osmfoundation.org/wiki/Privacy_Policy
                          </a>
                        </td>
                      </tr>
                      {/* [VERIFY BEFORE POSTING] Voyage is part of MongoDB now; confirm this
                          is still the policy URL Voyage points API customers to. */}
                      {meaningSearch && (
                        <tr>
                          <td className="border-b border-gray-200 p-3">Voyage AI</td>
                          <td className="border-b border-gray-200 p-3">Turns the public text of business pages, and the words you search, into numbers that capture their meaning, so search can find related businesses when the words don&apos;t match. Gets the words you type, but we don&apos;t attach your account, location or IP address</td>
                          <td className="border-b border-gray-200 p-3">
                            <a
                              href="https://www.voyageai.com/privacy"
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label="Voyage AI privacy policy (opens in new window)"
                              className="text-amber hover:underline"
                            >
                              voyageai.com/privacy
                            </a>
                          </td>
                        </tr>
                      )}
                      <tr>
                        <td className="p-3">Cloudflare Turnstile</td>
                        <td className="p-3">Checks that a person, not a bot, is using our sign-up, sign-in, password reset, claim, review, correction, and waitlist forms</td>
                        <td className="p-3">
                          <a
                            href="https://www.cloudflare.com/privacypolicy/"
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Cloudflare privacy policy (opens in new window)"
                            className="text-amber hover:underline"
                          >
                            cloudflare.com/privacypolicy
                          </a>
                          {' and the '}
                          <a
                            href="https://www.cloudflare.com/turnstile-privacy-policy/"
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Cloudflare Turnstile privacy addendum (opens in new window)"
                            className="text-amber hover:underline"
                          >
                            Turnstile Privacy Addendum
                          </a>
                        </td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>
            </div>
            {isNext && (
              <p>
                On some forms, Cloudflare Turnstile checks that you&apos;re a person and not a bot. To
                do this, Cloudflare&apos;s script runs in your browser and Cloudflare receives
                technical information like your IP address and details about your browser and device.
                We only get back a pass or fail answer.
              </p>
            )}
          </section>

          <section id="data-retention" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">7. Data Retention</h2>
            <p>
              We retain your account data and personal information for as long as your account is
              active. If you delete your account:
            </p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>Your profile and personal information will be deleted within 30 days</li>
              <li>Business listings you own may be retained in an anonymized or unclaimed state for the benefit of the directory (you may request full removal)</li>
              {importUpdate ? (
                <>
                  <li>Community totals that already include your receipts may stay. We remove the link between your account and each counted record. What&apos;s left is an amount, a date and a business, and we don&apos;t use it to try to identify you. If you want your spend taken out, ask us before you delete your account, because afterwards we may not be able to tell which records were yours (see Section 4). We&apos;ll also honor any legal rights you have over what&apos;s left</li>
                  <li>Records of how you used pages stay, with the link to your account removed</li>
                  <li>Records of booking requests and claims you made may stay, with your name, contact details and documents removed</li>
                </>
              ) : (
                <li>Anonymized analytics data and aggregated spend totals that have already been incorporated into community statistics will not be retroactively removed</li>
              )}
              {isNext && (
                <>
                  {importUpdate ? (
                    <li>When you bring in your website, we don&apos;t keep a copy of the pages. We keep what you save to your page, a note of which website it came from, and anything we&apos;re holding for you until you upgrade. If you delete your account, we delete what we&apos;re holding.</li>
                  ) : (
                    <li>When you bring in your website, we don&apos;t keep a copy of the page. We keep only what you save to your page, plus a note of which website it came from.</li>
                  )}
                  <li>For AI writing help, we keep a record that a draft was requested, without the text. If you delete your account, your name is removed from those records.</li>
                  <li>For receipt reading, we keep a record that a read was asked for, without what was read. If you delete your account, your name is removed from those records.</li>
                  <li>For Cue on your dashboard, we keep a record that you used it, without what you typed or what Cue wrote. If you delete your account, your name is removed from those records.</li>
                </>
              )}
              <li>We may retain certain records longer when required by law, for fraud prevention, or for legitimate business purposes such as resolving disputes</li>
            </ul>
            {isNext && (
              <>
                <p>Some things have their own timing, whether or not you delete your account:</p>
                <ul className="list-disc list-inside space-y-1 pl-2">
                  <li>Receipt photos are deleted 12 months after the receipt is reviewed, or when you delete your account, whichever comes first</li>
                  {importUpdate && (
                    <li>Documents you send to claim or verify a business are deleted 12 months after we decide, or when you delete your account, whichever comes first</li>
                  )}
                  <li>Your mailing list sign-up stays until you unsubscribe or ask us to remove it. Deleting your account doesn&apos;t remove it</li>
                  <li>Stripe keeps records of payments under its own rules and the law</li>
                  <li>We keep a log of actions our team takes, which can include an account&apos;s reference number</li>
                  <li>Deleted information can stay in our backups for a limited time, until those backups are replaced</li>
                </ul>
              </>
            )}
          </section>

          <section id="your-rights" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">8. Your Rights</h2>
            {importUpdate ? (
              <>
                {/* Ticket 491. Requests and appeals are answered by hand:
                    docs/blacqlist/legal/admin-guides/privacy-requests-and-appeals.md */}
                <p>
                  Depending on where you live, you may have some or all of these rights over your
                  personal information. You can ask us no matter where you live.
                </p>
                <ul className="list-disc list-inside space-y-1 pl-2">
                  <li><strong>Access:</strong> Ask whether we have personal information about you, and get a copy of it</li>
                  <li><strong>Correction:</strong> Ask us to fix information that is wrong or incomplete</li>
                  <li><strong>Deletion:</strong> Delete your account and personal data yourself from Account → Settings, or request deletion by email</li>
                  <li><strong>Portability:</strong> Get your copy in a structured, machine-readable format where technically feasible</li>
                  <li><strong>Opt-out of aggregation:</strong> Choose, for each receipt you submit, whether it is included in community aggregate totals. You can change it from Account &rarr; Receipts until that receipt is approved (see Section 4)</li>
                  <li><strong>Opt-out of sale, ads and profiling:</strong> Say no to the sale or sharing of your personal information, to targeted advertising, and to automated profiling behind decisions with legal or similarly serious effects. We don&apos;t do any of these</li>
                  <li><strong>Sensitive information:</strong> Ask us to limit how we use sensitive information, or take back your consent to it. For example, information about race, or a document that shows your ID</li>
                  <li><strong>Appeal:</strong> Ask us to look again if we say no to a request</li>
                  <li><strong>Fair treatment:</strong> We won&apos;t refuse you service, charge you more, or treat you worse for using these rights</li>
                  <li><strong>Complaint:</strong> Complain to your state&apos;s attorney general or the privacy regulator where you live</li>
                </ul>
                <p className="mt-2">
                  <strong>California residents</strong> (CCPA): You have the right to know what
                  personal information we collect and how we use and disclose it, to get a copy of it,
                  to correct it, to delete it, to opt out of its sale or sharing, to limit the use of
                  sensitive information, and not to be treated worse for using these rights. We do not
                  sell personal information, or share it for cross-context behavioral advertising.
                </p>
                <p>
                  <strong>How to ask:</strong> email{' '}
                  <a
                    href="mailto:privacy@theblacqlist.com"
                    className="text-brand-black underline underline-offset-2 hover:text-amber transition-colors"
                  >
                    privacy@theblacqlist.com
                  </a>{' '}
                  with the subject line &ldquo;Privacy Request.&rdquo; We may need to check that
                  it&apos;s you, for example by asking you to write from the email address on your
                  account. Someone you&apos;ve authorized can ask for you, and we may ask for proof
                  that you authorized them.
                </p>
                <p>
                  <strong>When we answer:</strong> we aim to respond within 30 days, and we will
                  respond within the time the law requires. If the law allows more time and we need
                  it, we&apos;ll tell you and explain why.
                </p>
                <p>
                  <strong>If we say no:</strong> we&apos;ll tell you why. You can appeal by emailing
                  the same address with the subject line &ldquo;Privacy Appeal.&rdquo; We&apos;ll
                  answer in writing within the time the law requires. If you still disagree, you can
                  contact your state&apos;s attorney general.
                </p>
              </>
            ) : (
              <>
                <p>
                  Depending on your location, you may have the following rights regarding your personal
                  information:
                </p>
                <ul className="list-disc list-inside space-y-1 pl-2">
                  <li><strong>Access:</strong> Request a copy of the personal data we hold about you</li>
                  <li><strong>Correction:</strong> Request correction of inaccurate or incomplete data</li>
                  <li><strong>Deletion:</strong> Delete your account and personal data yourself from Account → Settings, or request deletion by email</li>
                  <li><strong>Opt-out of aggregation:</strong> Choose, for each receipt you submit, whether it is included in community aggregate totals &mdash; changeable from Account &rarr; Receipts until that receipt is approved (see Section 4)</li>
                  <li><strong>Portability:</strong> Request a copy of your data; we will provide it in a structured, machine-readable format where technically feasible</li>
                  <li><strong>Complaint:</strong> Lodge a complaint with a data protection supervisory authority in your jurisdiction</li>
                </ul>
                <p className="mt-2">
                  <strong>California residents</strong> (CCPA): You have the right to know what personal
                  information we collect, the right to delete it, and the right to opt out of its sale.
                  We do not sell personal information. To exercise your rights, contact us at{' '}
                  <a
                    href="mailto:privacy@theblacqlist.com"
                    className="text-brand-black underline underline-offset-2 hover:text-amber transition-colors"
                  >
                    privacy@theblacqlist.com
                  </a>
                  .
                </p>
                <p>
                  To exercise any of these rights, email{' '}
                  <a
                    href="mailto:privacy@theblacqlist.com"
                    className="text-brand-black underline underline-offset-2 hover:text-amber transition-colors"
                  >
                    privacy@theblacqlist.com
                  </a>{' '}
                  with the subject line &ldquo;Privacy Request.&rdquo; We will respond within 30 days.
                </p>
              </>
            )}
          </section>

          <section id="security" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">9. Security</h2>
            <p>
              We implement industry-standard security measures to protect your information, including:
            </p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>Encryption in transit (HTTPS/TLS) for all platform traffic</li>
              <li>Row-level security policies on our database that restrict data access by user identity</li>
              <li>Access controls limiting staff access to personal data on a need-to-know basis</li>
              <li>Error monitoring to detect and respond to security incidents</li>
            </ul>
            <p>
              No method of transmission over the internet or electronic storage is 100% secure. While
              we use commercially reasonable measures to protect your information, we cannot guarantee
              absolute security.
            </p>
          </section>

          <section id="changes" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">10. Changes to This Policy</h2>
            <p>
              We may update this Privacy Policy from time to time to reflect changes in our practices,
              technology, legal requirements, or for other operational reasons. We will notify
              registered users of material changes by email at least 14 days before they take effect.
              The &ldquo;Last updated&rdquo; date at the top of this page reflects when the most
              recent revision was made.
            </p>
            <p>
              {importUpdate
                ? 'Where the law requires your consent to a change, we will ask for it. Otherwise, your'
                : 'Your'}{' '}
              continued use of the platform after changes take effect
              constitutes acceptance of the updated Privacy Policy.
            </p>
          </section>

          <section id="contact" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">11. Contact Us</h2>
            <p>
              For privacy questions, rights requests, or concerns about how we handle your information:
            </p>
            <p>
              <strong>Email:</strong>{' '}
              <a
                href="mailto:privacy@theblacqlist.com"
                className="text-brand-black underline underline-offset-2 hover:text-amber transition-colors"
              >
                privacy@theblacqlist.com
              </a>
            </p>
            <p>
              <strong>The BLACQList</strong>, operated by BLACQList, LLC
              <br />
              3133 Maple Dr NE, Ste 240 #1130
              <br />
              Atlanta, GA 30305
            </p>
          </section>

          <div className="mt-16 pt-8 border-t border-gray-200">
            <Link
              href="/terms"
              className="text-amber font-bold text-lg hover:underline"
            >
              Read Our Terms of Service →
            </Link>
          </div>
        </div>
      </Section>
    </>
  )
}
