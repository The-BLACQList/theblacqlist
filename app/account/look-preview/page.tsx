import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'

import { isFeatureEnabled } from '@/lib/env'
import { actionName, CARD_RADIUS, FOCUS_RING, photoAlt, TARGET } from '@/components/account/refresh/look'
import { ProgressBar } from '@/components/account/refresh/ProgressBar'
import { Scrim } from '@/components/account/refresh/Scrim'
import { SectionHeading } from '@/components/account/refresh/SectionHeading'
import { TypeLedFind } from '@/components/account/refresh/TypeLedFind'

export const metadata: Metadata = {
  title: 'Round 3 Look Preview | Account',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
}

/**
 * Ticket 408: a look-only preview of the round 3 shared pieces, so the founder
 * can see them before 409–412 place them on real pages. Sample names are made
 * up. Behind FEATURE_ACCOUNT_REFRESH, so Production answers 404.
 */
export default function LookPreviewPage() {
  if (!isFeatureEnabled('accountRefresh')) notFound()

  const placeName = 'Peach & Rye Kitchen'
  const pill = `${TARGET} justify-center rounded-full px-5 font-subhead text-sm font-semibold ${FOCUS_RING}`

  return (
    <div className="grid gap-10 pb-16" data-testid="look-preview">
      <header className="grid gap-2">
        <p className="font-subhead text-xs font-bold uppercase tracking-[0.14em] text-charcoal">Preview Only</p>
        <h1 className="font-headline text-[32px] leading-tight text-ink md:text-[40px]">The Round 3 Look</h1>
        <p className="max-w-prose font-subhead text-base text-charcoal">
          The shared pieces from ticket 408. Pages 409–412 use them. Names are samples. Press Tab to see the focus ring.
        </p>
      </header>

      <section aria-labelledby="your-page" className={`grid gap-4 border border-[#E7E6EB] bg-white p-5 md:p-8 ${CARD_RADIUS}`}>
        <SectionHeading
          id="your-page"
          title="Your Page"
          sub="Three steps left. Each one helps members find you."
          action={{ href: '/dashboard', label: 'See All' }}
        />
        <ProgressBar done={5} total={8} label="Your Page" />
        <ProgressBar done={8} total={8} label="Profile" />
      </section>

      <section aria-labelledby="more-finds" className="grid gap-4">
        <SectionHeading
          id="more-finds"
          title="More Finds"
          sub="New on Thursdays."
          action={{ href: '/account/recommended', label: 'See More' }}
        />
        <div className="grid gap-4 md:grid-cols-2">
          <TypeLedFind
            eyebrow="Found for You"
            reason="Because you saved Ember Room, and you like Food & Dining."
            name="Sable & Steam"
            href="/account/look-preview"
            fact="East Point · Open 7 AM to 3 PM"
          >
            <button type="button" aria-label={actionName('Save', 'Sable & Steam')} className={`${pill} bg-ground text-white`}>
              Save
            </button>
            <button
              type="button"
              aria-label={actionName('Been There', 'Sable & Steam')}
              className={`${pill} border border-ground bg-white text-ink`}
            >
              Been There
            </button>
          </TypeLedFind>
          <TypeLedFind
            eyebrow="No Cover Photo Yet"
            reason="Two new reviews this week. Reply while they're fresh."
            name="Kiln & Clay Studio"
            href="/account/look-preview"
            fact="Decatur"
          >
            <button type="button" aria-label={actionName('Reply', 'Kiln & Clay Studio')} className={`${pill} bg-ground text-white`}>
              Reply
            </button>
            <Link
              href="/account/look-preview"
              className={`${TARGET} font-subhead text-sm font-semibold text-amber underline-offset-4 hover:underline ${FOCUS_RING}`}
            >
              Add a Cover Photo
            </Link>
          </TypeLedFind>
        </div>
      </section>

      <section aria-labelledby="photo-card" className="grid gap-4">
        <SectionHeading id="photo-card" title="With a Photo" sub="Words sit on the dark shade, never gold on a photo." />
        <article className={`relative isolate min-h-[360px] overflow-hidden bg-ground ${CARD_RADIUS}`}>
          <Image
            src="/images/editorial/peach-and-rye-kitchen.webp"
            alt={photoAlt({ placeName, caption: '', namedNearby: true })}
            fill
            sizes="(min-width: 768px) 720px, 100vw"
            className="-z-10 object-cover"
          />
          <Scrim />
          <div className="absolute inset-x-0 bottom-0 grid gap-2 p-5 md:p-8">
            <p className="font-subhead text-xs font-bold uppercase tracking-[0.14em] text-white">Your Pick This Week</p>
            <h3 className="font-headline text-[26px] leading-tight text-white md:text-[32px]">{placeName}</h3>
            <p className="font-subhead text-sm text-white/90">Atlanta · Sample Photo</p>
            <div className="mt-2 flex flex-wrap gap-3">
              <button type="button" aria-label={actionName('Save', placeName)} className={`${pill} bg-white text-ink`}>
                Save
              </button>
              <button type="button" aria-label={actionName('Open', placeName)} className={`${pill} bg-gold text-ground`}>
                Open
              </button>
            </div>
          </div>
        </article>
      </section>
    </div>
  )
}
