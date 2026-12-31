import type { ReactNode } from 'react'
import Link from 'next/link'
import { Section } from '@/components/layout/section'
import { PageHeader } from '@/components/layout/page-header'
import {
  IMPORT_UPDATE,
  importUpdateSubtitle,
  latestLabel,
  TERMS_PAID_PLANS,
  type PolicyVersion,
} from '@/lib/legal/policyUpdate'

interface TermsOfServiceProps {
  /** `current` is the June 30 text. `next` adds the October 2026 update (ticket 139). */
  version: PolicyVersion
  /** Shown under the title, for the "update coming" or "preview" note. */
  notice?: ReactNode
  /**
   * The dated update (ticket 475, IMPORT_UPDATE): the fuller website import and
   * the wording fixes that ride with it. On at /terms/upcoming, and on /terms
   * from its date.
   */
  importUpdate?: boolean
}

// [Needs professional review] Everything inside an `isNext` block is the
// October 2026 update from docs/blacqlist/legal/ai-and-site-import-policy-update-2026-10.md.
// Counsel reviews it before the notice email goes out.
// [Needs professional review] So is everything behind `importUpdate`, from
// docs/blacqlist/legal/fuller-site-import-policy-update-2027-01.md, which also
// covers the second legal review (ticket 491). Indemnification is left out on
// purpose until a lawyer approves it (founder 2026-12-24).
export function TermsOfService({ version, notice, importUpdate = false }: TermsOfServiceProps) {
  const isNext = version === 'next'
  return (
    <>
      <Section variant="pale-lavender">
        <PageHeader
          title="Terms of Service"
          subtitle={
            isNext && importUpdate
              ? importUpdateSubtitle(
                  new Date(),
                  latestLabel(IMPORT_UPDATE.postedOnLabel, TERMS_PAID_PLANS.postedOnLabel)
                )
              : isNext
                ? `Last updated: ${TERMS_PAID_PLANS.postedOnLabel}`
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
              <li><a href="#acceptance" className="text-amber hover:underline">Acceptance of Terms</a></li>
              <li><a href="#the-platform" className="text-amber hover:underline">The Platform</a></li>
              <li><a href="#user-accounts" className="text-amber hover:underline">User Accounts</a></li>
              <li><a href="#business-listings" className="text-amber hover:underline">Business Listings</a></li>
              <li><a href="#creator-listings" className="text-amber hover:underline">Creator Pages</a></li>
              <li><a href="#community-content" className="text-amber hover:underline">Community Content</a></li>
              <li><a href="#receipt-data" className="text-amber hover:underline">Receipt and Spend Data</a></li>
              <li><a href="#prohibited-uses" className="text-amber hover:underline">Prohibited Uses</a></li>
              <li><a href="#intellectual-property" className="text-amber hover:underline">Intellectual Property</a></li>
              <li><a href="#disclaimers" className="text-amber hover:underline">Disclaimers</a></li>
              <li><a href="#limitation-of-liability" className="text-amber hover:underline">Limitation of Liability</a></li>
              <li><a href="#termination" className="text-amber hover:underline">Termination</a></li>
              <li><a href="#paid-plans" className="text-amber hover:underline">Paid Plans and Billing</a></li>
              <li><a href="#governing-law" className="text-amber hover:underline">Governing Law</a></li>
              <li><a href="#changes" className="text-amber hover:underline">Changes to Terms</a></li>
              <li><a href="#contact" className="text-amber hover:underline">Contact</a></li>
            </ol>
          </nav>

          <section id="acceptance" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">1. Acceptance of Terms</h2>
            <p>
              By accessing or using The BLACQList (&ldquo;the Platform&rdquo;), you agree to be bound
              by these Terms of Service (&ldquo;Terms&rdquo;) and our{' '}
              <Link href="/privacy" className="text-brand-black underline underline-offset-2 hover:text-amber transition-colors">
                Privacy Policy
              </Link>
              , which is incorporated by reference. If you do not agree to these Terms, do not use
              the Platform.
              {importUpdate &&
                ' The Platform is operated by BLACQList, LLC. In these Terms, “The BLACQList,” “we” and “us” mean that company.'}
            </p>
            <p>
              These Terms apply to all visitors, registered users, business owners who create or
              claim listings, and any other person who accesses or uses the Platform. By creating
              an account or submitting a listing, you represent that you are at least 18 years of
              age and have the legal authority to enter into this agreement.
            </p>
          </section>

          <section id="the-platform" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">2. The Platform</h2>
            <p>
              {isNext
                ? 'The BLACQList is a directory and discovery platform that centers Black-owned businesses in the United States and also lists Ally businesses that support them.'
                : 'The BLACQList is a directory and discovery platform for Black-owned businesses in the United States.'}{' '}
              We provide tools that allow businesses to create, manage, and promote
              their listings, and that allow community members to discover, save, review, and support
              those businesses.
            </p>
            {importUpdate ? (
              <p>
                The BLACQList does not independently verify all information submitted by business
                owners. &ldquo;Verified&rdquo; means the owner sent us documents, issued by someone
                else, that tie them to the business, and a person on our team reviewed them.
                &ldquo;Certified by The BLACQList&rdquo; means a Verified business also meets the
                marks listed on{' '}
                <Link href="/about/trust" className="text-brand-black underline underline-offset-2 hover:text-amber transition-colors">
                  How Trust Works Here
                </Link>
                , such as its reviews and its time on the Platform. Neither badge is for sale. Even so,
                we cannot guarantee the accuracy of any listing information. Users should verify business information
                independently before transacting.
              </p>
            ) : (
              <p>
                The BLACQList does not independently verify all information submitted by business
                owners. Listings with a &ldquo;Verified&rdquo; or &ldquo;Certified by The BLACQList&rdquo;
                badge have been reviewed through our verification process, but we cannot guarantee
                the accuracy of any listing information. Users should verify business information
                independently before transacting.
              </p>
            )}
          </section>

          <section id="user-accounts" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">3. User Accounts</h2>
            <p>To create an account, you must:</p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>Provide accurate, complete, and current registration information</li>
              <li>Be at least 18 years of age</li>
              <li>Keep your account credentials secure and not share them with others</li>
              <li>Notify us immediately of any unauthorized use of your account at{' '}
                <a href="mailto:support@theblacqlist.com" className="text-brand-black underline underline-offset-2 hover:text-amber transition-colors">
                  support@theblacqlist.com
                </a>
              </li>
            </ul>
            {importUpdate ? (
              <p>
                You are responsible for activity on your account that you carry out or allow. We are
                not liable for losses that happen because you did not keep your sign-in details
                secure. That does not cover losses caused by a security failure on our side.
              </p>
            ) : (
              <p>
                You are responsible for all activity that occurs under your account, whether or not
                you authorized it. We will not be liable for losses arising from unauthorized use of
                your account where you failed to maintain the security of your credentials.
              </p>
            )}
            <p>
              You may not create more than one account per person. Accounts created to circumvent
              suspension or to misrepresent business ownership are prohibited.
            </p>
          </section>

          {/* [Needs professional review] The §4 ownership definitions and the
              label-conditional warranty below are legally load-bearing (they interact
              with the §1981 / editorial-directory analysis in
              docs/blacqlist/legal/legal-pages-and-discrimination-risk-review.md and the
              attorney redline). Have counsel review before this ships to production.
              Labels are Ally-only from 2026-10-16 (#243); this wording caught up 2026-10-19. */}
          <section id="business-listings" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">4. Business Listings</h2>
            {importUpdate ? (
              <p>
                <strong>Editorial focus.</strong> The BLACQList is an editorial directory that centers
                and elevates Black-owned businesses. In these Terms, a business is
                &ldquo;Black-owned&rdquo; when one or more Black or African American people together
                own at least 51% of it and have meaningful operational control or management
                authority. Business listings carry no ownership label, except that a business that
                does not meet this definition may be listed as an &ldquo;Ally,&rdquo; meaning a
                business that supports Black-owned businesses but is not itself Black-owned. How
                listings are presented and prioritized is an editorial decision. The weekly Featured
                badge is earned by activity, as described on our How Ranking Works page. We may
                decline, remove, or re-label any submission without prior notice and, to the extent
                the law allows, without liability.
              </p>
            ) : (
              <p>
                <strong>Editorial focus.</strong> The BLACQList is an editorial directory that centers
                and elevates Black-owned businesses, meaning businesses in which Black or African
                American individual(s) hold majority ownership (≥51%) and exercise meaningful
                operational control or management authority. Business listings carry no ownership
                label, except that a business that is not majority Black-owned may be listed as an
                &ldquo;Ally,&rdquo; meaning a business that supports Black-owned businesses but is not
                itself majority Black-owned. How listings are presented and prioritized is an
                editorial decision. The weekly Featured badge is earned by activity, as described on
                our How Ranking Works page. We reserve the right to decline, remove, or re-label any
                submission, and to exercise that discretion without prior notice and without liability.
              </p>
            )}
            {/* Ticket 508. Legal wording: the founder OKs it before it ships. */}
            <p>
              <strong>Black Institutions.</strong> An organization that no one owns privately, such as
              a historically Black college, a museum, a nonprofit or a member-owned credit union, may
              be listed as a &ldquo;Black Institution&rdquo; when it is Black-led or dedicated to Black
              communities, history or culture. We decide which pages carry this label.
            </p>
            {importUpdate && (
              <p>
                <strong>Open to every business.</strong> A business does not have to be Black-owned
                to join. Who can buy a plan, our standard prices, and the paid features you get do not
                depend on the race or ethnicity of a business&apos;s owners. We may offer discounts,
                promotions, sponsorships or other benefits under their own rules, in line with the
                law. An owner&apos;s race or ethnicity does not decide a business&apos;s place in
                standard search results. Our{' '}
                <Link href="/how-ranking-works" className="text-brand-black underline underline-offset-2 hover:text-amber transition-colors">
                  How Ranking Works
                </Link>{' '}
                page explains the order.
              </p>
            )}
            <p>Business owners who create or claim listings represent and warrant that:</p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>They have authority to represent the business (as an owner, partner, or authorized agent)</li>
              <li>All information submitted is accurate, complete, and not misleading</li>
              <li>
                If they list as an Ally, that label is accurate: the business supports Black-owned
                businesses and is not itself {importUpdate ? 'Black-owned, as defined above' : 'majority Black-owned'}
              </li>
              {isNext ? (
                <>
                  <li>
                    Any images, logos, or content submitted, including photos picked from a website and
                    AI drafts they choose to use, are theirs or used with permission, and do not violate
                    anyone&apos;s intellectual property, privacy, or publicity rights
                  </li>
                  <li>
                    Any website or link-in-bio page they ask us to read belongs to their business, or
                    they are authorized to use it for the business
                  </li>
                </>
              ) : (
                <li>Any images, logos, or content submitted do not violate third-party intellectual property rights</li>
              )}
              <li>The business is operating lawfully and in compliance with applicable laws</li>
            </ul>
            {isNext && (
              <>
                <p>
                  <strong>Bringing in your website.</strong>{' '}
                  {importUpdate ? (
                    <>
                      You can give us a link to your business website so we can suggest details for
                      your page. Only give us a link to your own business&apos;s site, or a site
                      you&apos;re authorized to use for it. When you do, you&apos;re directing us to
                      read that page, up to four more public pages on the same site, and your
                      store&apos;s public product list if it&apos;s a Shopify store. You&apos;re also
                      directing us to use AI to suggest details from them. We read the site when you
                      ask, and when you open your page editor or page setup while your page has no
                      services yet. We may decline any page, and we may review or remove any listing
                      set up this way.
                    </>
                  ) : (
                    <>
                      You can ask us to read a public web page to fill in your draft. Only give us a
                      link to your own business&apos;s site, or a page you&apos;re authorized to use
                      for it. When you ask, you&apos;re directing us to make that one request for you.
                      We may decline any page, and we may review or remove any listing set up this way.
                    </>
                  )}
                </p>
                <p>
                  <strong>AI writing help.</strong> We may offer AI drafts for your page. AI drafts
                  are suggestions. They can be wrong, out of date, or a poor fit, and our team
                  doesn&apos;t check them before you see them. Read every draft before you use it.
                </p>
                <p>
                  When you use a draft, with or without edits, it becomes your listing content.
                  You&apos;re responsible for it, and the promises above about accuracy apply to it
                  the same as anything you write yourself.
                </p>
                <p>
                  Don&apos;t use AI help to write anything false or misleading, such as made-up
                  reviews, testimonials, awards, licenses, prices, or health or legal claims.
                </p>
                <p>
                  We don&apos;t promise that AI drafts or search titles will improve how your page
                  ranks in search engines or on The BLACQList. AI help may have limits, may change,
                  and may be paused or turned off at any time.
                </p>
              </>
            )}
            <p>
              We reserve the right to remove, modify, or decline any listing that violates these
              Terms, contains false or misleading information, is submitted fraudulently, or is
              otherwise inconsistent with the purpose and values of the Platform. We may exercise
              this right without prior notice and{importUpdate && ', to the extent the law allows,'}{' '}
              without liability to you.
            </p>
            <p>
              Business listing content you make public (business name, description, address, hours,
              contact information, and photos) may be indexed by search engines and distributed by
              third-party data aggregators. We are not responsible for how third parties use
              publicly listed information.
            </p>
          </section>

          {/* [Needs professional review] Ticket 132. The creator definitions, the
              Ally Creator label, the 18+ warranty and the partnership language below are new.
              Founder signed off on the copy 2026-10-08 and approved merging 2026-10-19 with
              legal review to follow. Creator labels are Ally-only from 2026-10-19 (founder:
              no Black Creator label). Counsel should review this section alongside §4. */}
          <section id="creator-listings" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">5. Creator Pages</h2>
            <p>
              <strong>Who can have a creator page.</strong> A creator page is a page about one
              person who makes content, such as an influencer, video creator, podcaster, streamer,
              or writer. Creators add their own pages. We do not create a page about a person
              without that person&apos;s consent, and you may not create a creator page about
              someone else. You must be at least 18 years old to have a creator page.
            </p>
            {importUpdate && (
              <p>
                <strong>Creators of any race.</strong> Creators can take part in the Platform whatever
                their race or ethnicity. Our editorial mission guides the communities, stories and
                creative work we highlight. Who can buy the paid services we offer does not depend on
                a creator&apos;s race or ethnicity.
              </p>
            )}
            <p>
              <strong>Creator labels.</strong> Creator pages carry no ownership label, except
              that a creator who is not Black may be listed as an &ldquo;Ally Creator,&rdquo;
              meaning a creator who is not Black and who supports Black-owned businesses and
              creators.{' '}
              {importUpdate &&
                'Listing as an Ally Creator is your choice and your own statement. We do not guess anyone’s race or ethnicity. '}
              As with business listings, how creator pages are presented is an
              editorial decision, and we may decline, remove, or re-label any creator page
              without prior notice and{importUpdate && ', to the extent the law allows,'} without
              liability.
            </p>
            <p>Creators who add a page represent and warrant that:</p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>The page is about them, and they are at least 18 years old</li>
              <li>They run the social accounts and other profiles the page links to</li>
              <li>If they list as an Ally Creator, that label is accurate</li>
              <li>
                The audience size they choose is their honest estimate. It is shown on the page as
                self-reported, and we do not check it
              </li>
              <li>No one under 18 is presented as the creator</li>
              <li>Any images, videos, or other content submitted do not violate third-party rights</li>
            </ul>
            <p>
              <strong>Partnerships.</strong> Any page may say it is open to partnerships (&ldquo;Open
              to brand deals&rdquo; on creator pages, &ldquo;Open to creator partnerships &amp;
              sponsorships&rdquo; on other pages). This is the page owner&apos;s own statement.
              The BLACQList does not make introductions, arrange or guarantee deals, or take part in any
              agreement between creators and businesses, and is not responsible for those
              agreements. Creators are responsible for disclosing paid partnerships and sponsored
              content as the law requires, including the U.S. Federal Trade Commission&apos;s
              Endorsement Guides.
            </p>
            <p>
              Creator page content you make public (your name, description, photos, links, and the
              details you choose) may be indexed by search engines and distributed by third-party
              data aggregators. We are not responsible for how third parties use publicly listed
              information.
            </p>
          </section>

          {/* [Needs professional review] Ticket 299 (founder 2026-12-01): the
              Community Guidelines link here, the three new bullets in section 8 and
              the restrict and ban paragraph in section 12. Effective on posting like
              the other pre-launch updates (TERMS_PAID_PLANS.postedOnLabel). The rules
              target conduct and apply to every account the same way (42 U.S.C. 1981,
              Unruh); counsel reviews the wording. */}
          <section id="community-content" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">6. Community Content</h2>
            {importUpdate ? (
              <>
                <p>
                  <strong>What you post publicly.</strong> Reviews, photos, posts, replies, and the
                  details you put on a business or creator page are your &ldquo;Public Content.&rdquo;
                  You grant The BLACQList a non-exclusive, worldwide, royalty-free license to host,
                  reproduce, display, format, distribute, and adapt your Public Content as reasonably
                  needed to operate, maintain, improve, and promote the Platform. That includes
                  editorial features, collections, newsletters, and social media that highlight the
                  businesses and creators taking part.
                </p>
                <p>
                  You keep the rights you hold in your content. This license lasts while your content
                  is on the Platform, and for a reasonable time afterward as needed to maintain
                  backups, finish uses already under way, resolve disputes, and meet legal
                  obligations.
                </p>
                <p>
                  <strong>Paid ads.</strong> We will ask for your separate permission before we use
                  your face, your words as a testimonial, or a personal photo in a paid ad.
                </p>
                <p>
                  <strong>What you send us privately.</strong> Receipts, and documents you send to
                  claim or verify a business, are your &ldquo;Private Submissions.&rdquo; They are not
                  Public Content, and we do not publish them. You allow us and our service providers
                  to store and use them only to check them, to count a receipt in community totals
                  (unless you keep it out), to run a feature you ask for, to prevent fraud, and to meet
                  our legal duties. That permission ends when we delete them. Section 7 and our Privacy
                  Policy say who can see them. You keep any ownership rights you hold in them.
                </p>
                <p>Together, these are your &ldquo;User Content.&rdquo;</p>
              </>
            ) : (
              <p>
                By submitting reviews, receipts, photos, or other content to the Platform
                (&ldquo;User Content&rdquo;), you grant The BLACQList a non-exclusive, worldwide,
                royalty-free, perpetual license to use, reproduce, display, distribute, and prepare
                derivative works of that content solely for the purpose of operating and improving
                the Platform. You retain ownership of your User Content.
              </p>
            )}
            <p>You represent that your User Content:</p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>Is accurate to the best of your knowledge</li>
              <li>Does not infringe any third party&apos;s intellectual property, privacy, or publicity rights</li>
              <li>Does not contain false, defamatory, harassing, abusive, racist, or discriminatory material</li>
              <li>
                {importUpdate
                  ? 'Is not spam and, if it is a review, is not commercially motivated beyond genuine community sharing'
                  : 'Is not spam or commercially motivated beyond genuine community sharing'}
              </li>
              <li>Does not violate any applicable law or regulation</li>
            </ul>
            <p>
              We reserve the right to{' '}
              {importUpdate ? 'review, moderate, or remove' : 'review, moderate, edit, or remove'} User
              Content that violates these Terms or our{' '}
              <Link href="/guidelines" className="text-amber hover:underline">
                Community Guidelines
              </Link>
              , which are part of these Terms.
              {importUpdate && ' We may publish or remove a review, but we do not change its words.'}
            </p>
          </section>

          {/* [Needs professional review] The aggregation-consent bullet below was
              corrected (founder decision 2026-08-17, merged 2026-10-19): it
              previously described an account-settings opt-out, which the product
              does not provide. What exists is a per-receipt choice that locks when
              a reviewer approves the receipt (lib/actions/spend/updateReceiptSubmission.ts).
              Narrowing a stated consent term is a change counsel should see.
              tests/opt-out-copy.test.ts pins the corrected wording to the guard
              that enforces it. */}
          <section id="receipt-data" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">7. Receipt and Spend Data</h2>
            <p>When you submit receipts through the community spend feature, you confirm that:</p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>The receipt represents a genuine transaction you made</li>
              <li>You are the submitting party and have the right to upload the receipt</li>
              <li>
                {importUpdate
                  ? 'You consent to your receipt being reviewed, for verification purposes, by our team and by the business you bought from'
                  : 'You consent to your spend data being reviewed by our team for verification purposes'}
              </li>
              <li>You consent to your spend data being included in community aggregate totals, unless you opt that receipt out when you submit it, or from Account &rarr; Receipts before it is approved</li>
            </ul>
            {/* [Needs professional review] Receipt reading (ticket 163). Merge only after
                counsel review, together with switching FEATURE_RECEIPT_READ on.
                docs/blacqlist/legal/receipt-reading-policy-update-2026-11.md */}
            {isNext && (
              <p>
                <strong>Reading your receipt.</strong> If you tick &ldquo;Read my receipt for
                me,&rdquo; an AI provider reads the photo and fills in the business, total and date
                for you (see our{' '}
                <Link href="/privacy#receipt-reading" className="text-brand-black underline underline-offset-2 hover:text-amber transition-colors">
                  Privacy Policy
                </Link>
                ). It&apos;s optional, and it can get things wrong. Check each field before you add
                the receipt. The promises above apply to what you add, whether you typed it or it
                was filled in from your photo. This help may have limits, may change, and we may
                pause it or turn it off without notice.
              </p>
            )}
            {importUpdate && (
              <>
                <p>
                  <strong>What The Collective shows.</strong> If you include a receipt in community
                  totals, information from it may count toward public totals, show that a business
                  has community spend, and appear in recent activity on The Collective, as our Privacy
                  Policy explains. We do not publicly show your receipt or say that you added it.
                </p>
                <p>
                  <strong>Covering private details.</strong> You may cover personal, financial, or
                  other sensitive information that is not needed to check your purchase, such as a
                  card number. Leave the business, the date and the total showing. You may not make up
                  a receipt, or change its business, date, amount, or other important details in a
                  misleading way.
                </p>
              </>
            )}
            {importUpdate && (
              <p>
                <strong>If you own the business.</strong> When you review a customer&apos;s receipt,
                you may use what you see only to check that purchase. You may not copy it, share it,
                or use it for anything else, such as marketing or contacting the customer.
              </p>
            )}
            <p>
              Submitting fraudulent receipts, receipts for transactions you did not make, or{' '}
              {importUpdate ? 'receipts changed to misrepresent a purchase' : 'doctored receipts'} is a
              material breach of these Terms and may result in{' '}
              {importUpdate ? 'account' : 'immediate account'} termination and referral to appropriate
              authorities.
            </p>
          </section>

          <section id="prohibited-uses" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">8. Prohibited Uses</h2>
            <p>You may not use the Platform to:</p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>Scrape, crawl, or systematically extract data without our prior written permission</li>
              <li>Submit false, fraudulent, or misleading business claims or listing information</li>
              <li>Submit fraudulent receipts or spend data</li>
              <li>Attempt to gain unauthorized access to any part of the Platform, its systems, or other users&apos; accounts</li>
              <li>Interfere with, disrupt, or degrade the Platform&apos;s operation or other users&apos; experience</li>
              <li>Use the Platform for any unlawful purpose or in violation of applicable law</li>
              <li>Harass, threaten, or intimidate other users or business owners</li>
              <li>Impersonate another person or entity</li>
              <li>Post content containing viruses, malware, or other harmful code</li>
              <li>Post hateful, racist, or discriminatory content, or treat anyone as less because of their race or another protected trait</li>
              <li>
                Present AI-generated or AI-altered images as real photos of your products, food, work, or space{' '}
                {importUpdate
                  ? 'in a way that misleads people (ordinary edits such as cropping, lighting and color are fine, and AI-made art for flyers and ads is allowed)'
                  : '(AI-made art for flyers and ads is allowed)'}
              </li>
              <li>Work against the Platform&apos;s purpose of supporting Black-owned businesses, for example by misrepresenting who owns a business, leaving fake or coordinated reviews, or harassing business owners</li>
            </ul>
          </section>

          <section id="intellectual-property" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">9. Intellectual Property</h2>
            <p>
              The BLACQList name, logo, wordmark, design system, platform software, and all original
              Platform content created by us are owned by The BLACQList and protected by copyright,
              trademark, and other intellectual property laws. You may not reproduce, distribute,
              modify, or create derivative works from our proprietary content without our prior
              written permission.
            </p>
            <p>
              {isNext ? (
                <>
                  Business listing content uploaded or brought in by business owners (business name,
                  description, photos, logos, and photos picked from the owner&apos;s website) remains
                  the property of those business owners
                  {importUpdate && ', or of whoever licensed it to them'}, subject to the license
                  granted in Section 6. As between you and us, AI drafts you choose to use on your page are treated as your
                  listing content.
                </>
              ) : (
                <>
                  Business listing content uploaded by business owners (business name, description,
                  photos, logos) remains the property of those business owners, subject to the license
                  granted in Section 6.
                </>
              )}
            </p>
            <h3 className="font-subhead font-semibold text-brand-black mt-4">
              Copyright Complaints (DMCA)
            </h3>
            <p>
              We respect intellectual property rights and respond to valid notices of alleged
              copyright infringement. If you believe content on the Platform infringes your
              copyright, send a written notice to our designated agent at{' '}
              <a
                href="mailto:notice@theblacqlist.com"
                className="text-brand-black underline underline-offset-2 hover:text-amber transition-colors"
              >
                notice@theblacqlist.com
              </a>{' '}
              including: your contact information, identification of the copyrighted work, the
              location of the allegedly infringing material on the Platform, a statement of good-faith
              belief that the use is unauthorized, a statement under penalty of perjury that your
              notice is accurate and you are authorized to act, and your physical or electronic
              signature. We will remove infringing material in appropriate cases{' '}
              {/* Ticket 491: docs/blacqlist/legal/admin-guides/repeat-copyright-complaints.md is
                  the policy this sentence points to. */}
              {importUpdate
                ? 'and, under a policy we maintain and reasonably carry out, we end the accounts of repeat copyright infringers in appropriate circumstances.'
                : 'and may terminate the accounts of repeat infringers.'}
            </p>
            <p className="text-sm text-charcoal-soft">
              Our designated agent for copyright notices is BLACQList, LLC, registered with the
              U.S. Copyright Office (Registration No. DMCA-1074879). Written notices may be sent to
              the designated agent at notice@theblacqlist.com or by mail at 3133 Maple Dr NE, Ste 240
              #1130, Atlanta, GA 30305.
            </p>
          </section>

          <section id="disclaimers" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">10. Disclaimers</h2>
            <p>
              The Platform is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo; without
              warranties of any kind, either express or implied, including but not limited to implied
              warranties of merchantability, fitness for a particular purpose, or non-infringement.
            </p>
            <p>We do not warrant that:</p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>Listing information is accurate, complete, or current</li>
              {isNext && (
                <li>AI drafts, or information brought in from a website, are accurate, complete, or right for your page</li>
              )}
              {importUpdate && (
                <li>Cue&apos;s answers, search answers, recommendations, or details read from a receipt are accurate, complete, or right for you</li>
              )}
              <li>The Platform will be uninterrupted, error-free, or secure</li>
              <li>Any goods or services offered by listed businesses meet any particular standard of quality</li>
            </ul>
            <p>
              The BLACQList is not a party to any transaction between users and listed businesses.
              We are not responsible for the quality, safety, legality, or any other aspect of
              goods or services offered by businesses listed on the Platform. Always verify
              business information independently before transacting.
            </p>
          </section>

          <section id="limitation-of-liability" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">11. Limitation of Liability</h2>
            <p>
              To the fullest extent permitted by applicable law, The BLACQList and its officers,
              directors, employees, and agents shall not be liable for any indirect, incidental,
              special, consequential, or punitive damages, including but not limited to loss of
              profits, data, goodwill, or other intangible losses, arising from:
            </p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>Your access to or use of (or inability to access or use) the Platform</li>
              <li>Any conduct or content of third parties on the Platform</li>
              <li>Inaccurate business listing information submitted by third parties</li>
              <li>Unauthorized access to or alteration of your data</li>
            </ul>
            <p>
              Our total liability to you for all claims arising from or relating to these Terms or
              the Platform shall not exceed the greater of (a) $100 USD or (b) the total amount
              you paid to The BLACQList in the twelve months preceding the claim.
            </p>
            <p>
              Some jurisdictions do not allow the exclusion of certain warranties or limitations
              of liability, so some of the above limitations may not apply to you.
              {importUpdate &&
                ' Nothing in these Terms limits or excludes liability that the law does not allow us to limit or exclude.'}
            </p>
          </section>

          <section id="termination" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">12. Termination</h2>
            <p>
              We may suspend or terminate your account or access to the Platform at any time, with
              or without notice, for violation of these Terms, fraudulent activity, conduct harmful
              to other users or the Platform, or for any other reason at our discretion.
            </p>
            <p>
              <strong>Restricting and banning accounts.</strong> Under our{' '}
              <Link href="/guidelines" className="text-amber hover:underline">
                Community Guidelines
              </Link>
              , we may restrict an account, which means it can&apos;t post anything new and its
              business pages stay up but leave Discover and search, or ban it, which means it
              can&apos;t sign in and its content and business pages are taken down. Racist or
              discriminatory language or behavior leads to a ban. A person on our team makes every
              restrict or ban decision. We will email you the reason, and you may appeal once by
              replying to that email within 14 days.
              {importUpdate && ' A ban also ends any paid plan and stops future renewals (see Section 13.9).'}
            </p>
            <p>
              You may delete your account at any time through your account settings. Upon account
              deletion, your personal information will be removed as described in our Privacy Policy.
              Publicly indexed listing content may persist in search engine caches beyond our control.
            </p>
            <p>
              Provisions that by their nature should survive termination will survive, including{' '}
              {importUpdate
                ? 'Sections 6, 9, 10, 11, 13 (for anything owed), and 14.'
                : 'Sections 5, 8, 9, 10, 12, and 13.'}
            </p>
          </section>

          {/* [Needs professional review] Ticket 144. Section 13 is the paid-plan
              text from docs/blacqlist/legal/subscription-terms-draft-2026-10.md, with the
              draft's bracketed choices set to its defaults (30 days, 15 days, no refunds,
              downgrades at the end of the term). The founder approved posting it on
              2026-10-29, effective on posting, with counsel review to follow. 13.4 and
              13.6 depend on the Stripe Customer Portal cancelling and downgrading at the
              end of the period, and 13.3's yearly reminder on Stripe's renewal reminder
              setting (ticket 145). Check both in the Stripe Dashboard.
              Ticket 238 (founder 2026-11-21): 13.1, 13.4 and 13.7 now say a plan belongs
              to the account and covers a set number of pages, effective on posting like
              the rest of section 13. */}
          <section id="paid-plans" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">13. Paid Plans and Billing</h2>
            <p>
              <strong>13.1 Plans.</strong> Some features need a paid plan. A plan belongs to your
              account and covers up to the number of your pages shown for it on our{' '}
              <Link href="/pricing" className="text-brand-black underline underline-offset-2 hover:text-amber transition-colors">
                Pricing page
              </Link>
              , along with its current price and what it includes.
            </p>
            <p>
              <strong>13.2 Billing.</strong> You pay in advance, monthly or yearly, depending on what
              you choose at checkout. Payments are processed by Stripe. Prices are in US dollars and
              do not include any taxes that apply.
            </p>
            {importUpdate ? (
              <p>
                <strong>13.3 Automatic renewal.</strong> Your plan renews automatically at the end of
                each monthly or yearly term unless you cancel before your renewal date. You authorize
                us and Stripe, our payment processor, to charge the payment method on file for each
                renewal at the then-current price, plus any taxes that apply. We will tell you at
                least 30 days before any price change takes effect for you, and give you any other
                notice the law requires. For yearly plans, we will email you at least 15 days before
                each renewal with the renewal date, the price, how often you are charged, and how to
                cancel.
              </p>
            ) : (
              <p>
                <strong>13.3 Automatic renewal.</strong> Your plan renews automatically at the end of
                each monthly or yearly term, and we charge the payment method on file at the
                then-current price, until you cancel. We will tell you at least 30 days before any
                price change takes effect for you. For yearly plans, we will email you at least 15 days
                before each renewal.
              </p>
            )}
            <p>
              <strong>13.4 Cancelling.</strong> You can cancel at any time from your dashboard under
              Upgrade, then Manage subscription. You do not need to contact us. When you cancel, your
              plan stays active until the end of the term you already paid for, then the pages it
              covered move to the free plan.
              {importUpdate &&
                ' If you cannot sign in, email support@theblacqlist.com and we will help you cancel.'}
            </p>
            <p>
              <strong>13.5 Refunds.</strong> Payments are non-refundable, including for partial
              months or years, except where the law requires otherwise{importUpdate && ', where Section 13.9 says so,'}{' '}
              or where we decide to give a refund.
            </p>
            <p>
              <strong>13.6 Changing plans.</strong> If you move to a higher plan, the change takes
              effect right away and Stripe charges the prorated difference. If you move to a lower
              plan, the change takes effect at the end of your current term. Content over the lower
              plan&apos;s limits, such as extra photos, videos, products and services, is hidden from
              your public page, not deleted, and shows again if you move back up.
            </p>
            <p>
              <strong>13.7 Failed payments.</strong> If a payment fails, we and Stripe will try again
              over a short period and let you know. Your plan stays active while we retry. If payment
              still fails, the pages your plan covered move to the free plan, with content handled as
              in 13.6.
            </p>
            <p>
              <strong>13.8 Free trials and promotions.</strong> We may offer a free period on a plan,
              for example to early testers. We will say at the start whether a card is needed and
              what happens when it ends. A free period that did not ask for a card ends on its own,
              with no charge.
            </p>
            {importUpdate ? (
              <>
                <p>
                  <strong>13.9 Ending your account.</strong> If you delete your account, your paid
                  plan is cancelled at the same time and no further charges are made. Section 13.5
                  applies to anything already paid.
                </p>
                <p>
                  If we ban or terminate your account, your paid plan ends and will not renew. If that
                  was for a material breach of these Terms, amounts already paid are not refunded,
                  except where the law requires otherwise. If we reverse a ban after an appeal, we
                  will restore the access you are eligible for and make up the paid time you lost
                  because of the ban, with a credit, extra time, or a refund.
                </p>
                <p>
                  If we end the service or a plan for any other reason, we will refund the unused part
                  of any prepaid term.
                </p>
              </>
            ) : (
              <p>
                <strong>13.9 Ending your account.</strong> If you delete your account, your paid plan
                is cancelled at the same time and no further charges are made. Section 13.5 applies to
                anything already paid. If we terminate your account under Section 12 for a breach of
                these Terms, no refund is due. If we end the service or a plan for any other reason, we
                will refund the unused part of any prepaid term.
              </p>
            )}
          </section>

          <section id="governing-law" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">14. Governing Law</h2>
            <p>
              These Terms are governed by and construed in accordance with the laws of the United
              States and the state of Georgia, without regard to its conflict of law principles.
              Any disputes arising from or relating to these Terms or the Platform shall be subject
              to the exclusive jurisdiction of the state and federal courts located in Georgia.
              {importUpdate &&
                ' This section does not take away any consumer protection that the law where you live gives you and does not let you give up.'}
            </p>
            <p>
              If any provision of these Terms is found to be unenforceable, the remaining provisions
              will remain in full force and effect.
            </p>
          </section>

          <section id="changes" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">15. Changes to Terms</h2>
            <p>
              We may update these Terms at any time. We will notify registered users of material
              changes by email at least 14 days before they take effect. The &ldquo;Last updated&rdquo;
              date at the top of this page reflects the most recent revision.
            </p>
            <p>
              {importUpdate
                ? 'Where the law requires your consent to a change, we will ask for it. Otherwise, continued'
                : 'Continued'}{' '}
              use of the Platform after changes take effect constitutes your acceptance of the
              updated Terms. If you do not agree to the updated Terms, you must stop using
              the Platform.
            </p>
          </section>

          <section id="contact" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">16. Contact</h2>
            <p>
              Questions about these Terms:{' '}
              <a
                href="mailto:legal@theblacqlist.com"
                className="text-brand-black underline underline-offset-2 hover:text-amber transition-colors"
              >
                legal@theblacqlist.com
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
              href="/privacy"
              className="text-amber font-bold text-lg hover:underline"
            >
              Read Our Privacy Policy →
            </Link>
          </div>
        </div>
      </Section>
    </>
  )
}
