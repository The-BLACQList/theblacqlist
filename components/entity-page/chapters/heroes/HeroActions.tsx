import type { ChapterData } from '../model'
import { Arr, ext, vars } from '../parts'
import { ContactLink } from '@/components/entity-page/ContactLink'
import { SaveButton } from '@/components/entity-page/SaveButton'
import { ShareButton } from '@/components/entity-page/ShareButton'

/** The second hero button: a jump to a chapter on the page. */
export interface HeroLink {
  href: string
  label: string
}

const AMBER = vars({ '--btn': 'var(--amber)', '--btn-fg': '#fff' })

/**
 * The hero's buttons, shared by the three looks (ticket 325).
 *
 * Live: the page's main button (ContactLink, so contact clicks still count),
 * the jump to a chapter, then Save, Share and Message as text links. Sample:
 * the same buttons switched off, as the sample pages have always shown them.
 *
 * `amber` is Big Cover's main button: the hero there is light, so the button
 * is amber, not gold (gold on dark, amber on light).
 */
export function HeroActions({
  data,
  secondary,
  amber = false,
  sampleSave = false,
}: {
  data: ChapterData
  secondary: HeroLink | null
  amber?: boolean
  /** Sample only: Save as a text link in the button row (Big Cover's sample). */
  sampleSave?: boolean
}) {
  const live = data.live
  if (!live) {
    return (
      <div className="btn-row">
        <button className="btn btn-fill" type="button" data-off style={amber ? AMBER : undefined}>
          {data.cta} <Arr />
        </button>
        {secondary && (
          <a className="btn btn-line" href={secondary.href} data-example-allow-links>
            {secondary.label}
          </a>
        )}
        {sampleSave && (
          <button className="tlink" type="button" data-off>
            Save
          </button>
        )}
      </div>
    )
  }
  return (
    <>
      <div className="btn-row">
        {live.cta && (
          <ContactLink
            className="btn btn-fill"
            href={live.cta.href}
            listingId={live.listingId}
            source="hero"
            style={amber ? AMBER : undefined}
            {...ext(live.cta.href)}
          >
            {live.cta.label} <Arr />
          </ContactLink>
        )}
        {secondary && (
          <a className="btn btn-line" href={secondary.href}>
            {secondary.label}
          </a>
        )}
      </div>
      {/* Save, Share and Message stay on phones too, where F01 drops the buttons above. */}
      <p className="hero-acts">
        <SaveButton
          listingId={live.listingId}
          initialSaved={live.initialSaved}
          variant="text"
          className="tlink"
        />
        <ShareButton
          listingName={live.listingName}
          listingId={live.listingId}
          listingSlug={live.listingSlug}
          cityName={live.cityName}
          categoryName={live.categoryName}
          label="Share"
          className="tlink"
        />
        {live.message && (
          <a className="tlink" href={live.message.href}>
            {live.message.label}
          </a>
        )}
        {live.messagingClosed && <span className="meta">Not Accepting Messages</span>}
      </p>
    </>
  )
}
