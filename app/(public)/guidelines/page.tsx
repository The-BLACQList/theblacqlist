import type { Metadata } from 'next'
import Link from 'next/link'
import { Section } from '@/components/layout/section'
import { PageHeader } from '@/components/layout/page-header'
import { SUPPORT_EMAIL } from '@/lib/email/support'
import { COMMUNITY_GUIDELINES } from '@/lib/legal/policyUpdate'
import { categoryFilterHref } from '@/lib/listings/url'

export const metadata: Metadata = {
  title: 'Community Guidelines | The BLACQList',
  description:
    'What is and is not allowed on The BLACQList: respect for everyone, real photos, and how we restrict or ban accounts.',
  robots: { index: true, follow: true },
}

export const revalidate = false

const PHOTOGRAPHERS_HREF = categoryFilterHref({ slug: 'photography-videography' }) ?? '/discover'
const DESIGNERS_HREF = categoryFilterHref({ slug: 'graphic-design' }) ?? '/discover'

const linkClass = 'text-amber hover:underline'

/**
 * Community Guidelines (ticket 299). Founder rules of 2026-12-01:
 *  - Racist or discriminatory language or behavior: the account is banned.
 *  - Behavior against the goal of uplifting Black-owned businesses: the
 *    account is restricted (can't post; pages stay up but leave Discover and
 *    search).
 *  - AI images are fine for flyers and ads, never for photos that show what a
 *    customer is buying. Owners are pointed to photographers and designers.
 *  - A person always decides; the user is emailed the reason and gets one
 *    appeal by replying within 14 days.
 * Terms sections 6, 8 and 12 point here. Ticket 300 added the Flyers & Ads
 * album and Report This Photo lines; ticket 303 builds Restrict and Ban.
 *
 * [Needs professional review] Every rule here is about conduct and applies to
 * every account the same way, never to who someone is (42 U.S.C. 1981, the
 * Unruh Act; see docs/blacqlist/legal/legal-pages-and-discrimination-risk-review.md).
 * Counsel reviews the wording; it is posted effective on posting like the
 * other pre-launch updates.
 */
export default function CommunityGuidelinesPage() {
  return (
    <>
      <Section variant="pale-lavender">
        <PageHeader
          title="Community Guidelines"
          subtitle={`Last updated: ${COMMUNITY_GUIDELINES.postedOnLabel}`}
        />
      </Section>

      <Section variant="white">
        <div className="max-w-2xl space-y-10 font-body text-charcoal leading-relaxed">
          <p className="text-lg">
            The BLACQList exists to help people find, support and grow Black-owned businesses.
            These guidelines keep it a place where that can happen. They apply to everyone who
            uses the site, whether you shop, run a business, create or support as an Ally, and
            they are part of our{' '}
            <Link href="/terms" className={linkClass}>
              Terms of Service
            </Link>
            .
          </p>

          <nav aria-label="Page contents" className="rounded-xl border border-gray-100 bg-white px-5 py-4">
            <p className="font-subhead text-sm font-semibold text-brand-black mb-3">Contents</p>
            <ol className="list-decimal ml-5 space-y-1 text-sm">
              <li><a href="#respect" className={linkClass}>Respect Everyone</a></li>
              <li><a href="#lift-each-other-up" className={linkClass}>Lift Each Other Up</a></li>
              <li><a href="#real-photos" className={linkClass}>Real Photos</a></li>
              <li><a href="#how-we-enforce" className={linkClass}>How We Enforce These Guidelines</a></li>
            </ol>
          </nav>

          <section id="respect" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">1. Respect Everyone</h2>
            <p>
              Racist or discriminatory language or behavior is not allowed anywhere on
              The BLACQList: in reviews, replies, messages, business pages, photos, posts or
              anything else you share. That includes slurs, hateful stereotypes, and treating or talking
              about people as less because of their race, ethnicity, national origin, religion,
              sex, gender identity, sexual orientation, disability or age.
            </p>
            <p>
              <strong>What happens:</strong> your account is banned. You can&apos;t sign in,
              everything you posted is hidden, and your business pages come down and can&apos;t
              be added again. Any paid plan ends, with no refund.
            </p>
          </section>

          <section id="lift-each-other-up" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">2. Lift Each Other Up</h2>
            <p>
              This site is here to uplift Black-owned businesses. Using it to work against that
              goal is not allowed. For example:
            </p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>Saying a business is Black-owned when it isn&apos;t, or misusing the Ally label</li>
              <li>Leaving fake or coordinated reviews to hurt a business</li>
              <li>Harassing business owners, their staff or their customers</li>
              <li>Posting false information about a business</li>
              <li>Spam, scams, or pulling customers away under false pretenses</li>
            </ul>
            <p>
              <strong>What happens:</strong> your account is restricted. You can&apos;t post
              anything new (reviews, replies, messages, photos, posts or pages) until we lift it.
              Your business pages stay up, but they don&apos;t appear in Discover or search while
              the restriction is in place.
            </p>
            <p>
              These rules are about what people do, never who they are. They apply the same way to
              every account.
            </p>
          </section>

          <section id="real-photos" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">3. Real Photos</h2>
            <p>Customers should know exactly what they are getting.</p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>
                <strong>Photos of your products, food, work or space must be real.</strong> No
                AI-generated or AI-altered images in your photo gallery. Everyday edits like
                cropping, light and color are fine.
              </li>
              <li>
                <strong>Flyers and ads can use AI.</strong> Your cover image, logo and Happening
                Now posts can use AI-made art. An AI-made flyer or ad added to your photos is filed
                under Flyers &amp; Ads and shows an AI-Made tag, so customers can tell it apart.
              </li>
              <li>
                <strong>Team photos show real people.</strong>
              </li>
            </ul>
            <p>
              Need real photos or a designer? Find a{' '}
              <Link href={PHOTOGRAPHERS_HREF} className={linkClass}>
                photographer
              </Link>{' '}
              or a{' '}
              <Link href={DESIGNERS_HREF} className={linkClass}>
                graphic designer
              </Link>{' '}
              on The BLACQList.
            </p>
            <p>
              Presenting AI-made images as real photos of what you sell counts as false information
              about a business (section 2). We may also remove the photo on its own. If a photo
              doesn&apos;t look like what a business sells, open it and use Report This Photo.
            </p>
          </section>

          <section id="how-we-enforce" className="space-y-3">
            <h2 className="font-headline text-xl text-brand-black">4. How We Enforce These Guidelines</h2>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>
                See something that breaks these guidelines? Use the Report link where you see it,
                or email{' '}
                <a href={`mailto:${SUPPORT_EMAIL}`} className={linkClass}>
                  {SUPPORT_EMAIL}
                </a>
                .
              </li>
              <li>
                A person on our team looks at every report and makes the call. Automatic checks can
                flag something for us, but they never restrict or ban an account on their own.
              </li>
              <li>
                We may remove a single review, reply, photo or post that breaks these guidelines
                without restricting your account.
              </li>
              <li>If we restrict or ban your account, we email you the reason.</li>
              <li>
                You can appeal once. Reply to that email within 14 days and tell us what you think
                we got wrong. We will look again and send you our final answer.
              </li>
            </ul>
          </section>
        </div>
      </Section>
    </>
  )
}
