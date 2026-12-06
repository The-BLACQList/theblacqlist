import type { ChapterData } from '../model'
import { Facts, Img } from '../parts'
import { HeroActions, type HeroLink } from './HeroActions'

/**
 * Big Cover (ticket 325, look `cover`): one wide cover photo with the name on
 * a plate over it. Best when the place is the draw. The Storefront sample's
 * hero, now one of three looks any page can use.
 */
export function CoverHero({
  data,
  coverAlt,
  secondary,
}: {
  data: ChapterData
  coverAlt: string
  secondary: HeroLink | null
}) {
  return (
    <header className="s-hero" id="top" data-hero data-look="cover">
      <div className="s-hero-photo">
        {data.cover && <Img className="hero-img" src={data.cover.src} alt={coverAlt} priority />}
      </div>
      <div className="wrap s-hero-foot">
        <div className="s-plate">
          <div className="s-id">
            {data.logo && <Img src={data.logo.src} alt="" width={52} height={52} priority />}
            <span className="label" style={{ color: 'var(--charcoal)' }}>
              {data.category}
            </span>
          </div>
          <h1 className="s-h1">{data.name}</h1>
          <p className="s-tag lede">{data.tagline}</p>
          <Facts data={data} />
          <HeroActions data={data} secondary={secondary} amber sampleSave />
        </div>
      </div>
    </header>
  )
}
