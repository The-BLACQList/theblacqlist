import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'

import { isFeatureEnabled } from '@/lib/env'
import { actionName, CARD_RADIUS, FOCUS_RING, photoAlt, TARGET } from '@/components/account/refresh/look'
import { PageToDoList } from '@/components/account/refresh/PageToDoList'
import { ProgressBar } from '@/components/account/refresh/ProgressBar'
import { Scrim } from '@/components/account/refresh/Scrim'
import { SectionHeading } from '@/components/account/refresh/SectionHeading'
import { TypeLedFind } from '@/components/account/refresh/TypeLedFind'
import { KitGallery } from '@/components/signed-in/gallery/KitGallery'
import type { ChecklistItem } from '@/lib/ai/checklist'
import { pageToDos } from '@/lib/listings/pageToDos'

export const metadata: Metadata = {
  title: 'Round 3 Look Preview | Account',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
}

/**
 * Ticket 408: a look-only preview of the round 3 shared pieces, so the founder
 * can see them before 409–412 place them on real pages. Sample names are made
 * up. Behind FEATURE_ACCOUNT_REFRESH, so Production answers 404.
 */
/** A made-up page with 6 items left and 9 done, as the editor's meter scores them. */
const SAMPLE_CHECKLIST: ChecklistItem[] = (
  [
    ['tagline', 10, true],
    ['description', 15, true],
    ['logo', 8, true],
    ['cover', 8, false],
    ['gallery', 6, false],
    ['cta', 10, true],
    ['extra_button', 5, false],
    ['contact', 10, true],
    ['hours', 10, false],
    ['where', 8, true],
    ['founded_year', 4, true],
    ['price_range', 4, false],
    ['social', 6, true],
    ['service', 8, true],
    ['meta_description', 5, false],
  ] as const
).map(([id, weight, passed]) => ({ id, label: id, hint: '', category: 'recommended', weight, passed }))

export default function LookPreviewPage() {
  if (!isFeatureEnabled('accountRefresh')) notFound()

  const placeName = 'Peach & Rye Kitchen'
  // Sample rows have no real page to open, so they go to My Business.
  const sample = pageToDos(SAMPLE_CHECKLIST, 'sample')
  const toMyBusiness = (t: (typeof sample.open)[number]) => ({ ...t, href: '/dashboard' })
  const sampleToDos = {
    ...sample,
    open: sample.open.map(toMyBusiness),
    done: sample.done.map(toMyBusiness),
    editHref: '/dashboard',
  }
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

      <PageToDoList id="your-page" title="Your Page" pageName="Kiln & Clay Studio" todos={sampleToDos} />
      <p className="-mt-6 font-subhead text-sm text-charcoal">
        Sample rows go to My Business, where the same list shows your real page and each row opens its spot in the
        editor.
      </p>

      <section aria-labelledby="done-bar" className={`grid gap-4 border border-[#E7E6EB] bg-white p-5 md:p-8 ${CARD_RADIUS}`}>
        <SectionHeading id="done-bar" title="When It's All Done" />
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

      {/* Ticket 417: the signed-in kit, only while FEATURE_SIGNED_IN_REFRESH is on. */}
      {isFeatureEnabled('signedInRefresh') && <KitGallery />}
    </div>
  )
}
