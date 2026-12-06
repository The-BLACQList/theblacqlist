import type { ChapterData } from '../model'
import { Facts, Img, vars } from '../parts'
import { HeroActions, type HeroLink } from './HeroActions'

/**
 * Photo First (ticket 325, look `photo`): the work up top, the name
 * underneath. Best when the work sells itself. The Creative sample's hero.
 *
 * Photo first in the markup too (founder, 2026-11-18, ticket 206), so screen
 * readers meet the hero in the order it is seen: the photo's description,
 * then the name. The figure holds nothing focusable.
 */
export function PhotoHero({
  data,
  coverAlt,
  secondary,
}: {
  data: ChapterData
  coverAlt: string
  secondary: HeroLink | null
}) {
  return (
    <header className="c-hero" id="top" data-hero data-look="photo">
      <figure className="c-a drift" style={vars({ '--k': '6%' })}>
        {data.cover && <Img className="hero-img" src={data.cover.src} alt={coverAlt} priority />}
      </figure>
      {/* The photo's alt text already says this; the caption is for sighted
          readers. A real page's cover is decorative (no alt), so no caption. */}
      {coverAlt && (
        <p className="c-cap" aria-hidden="true">
          {coverAlt}
        </p>
      )}
      <div className="c-title">
        <div className="c-meta">
          {data.logo && <Img src={data.logo.src} alt="" width={48} height={48} priority />}
          <span className="label" style={{ color: 'var(--charcoal)' }}>
            {data.category}
          </span>
        </div>
        <h1 className="c-h1">{data.name}</h1>
        <p className="c-tag lede">{data.tagline}</p>
        <Facts data={data} />
        <HeroActions data={data} secondary={secondary} />
      </div>
    </header>
  )
}
