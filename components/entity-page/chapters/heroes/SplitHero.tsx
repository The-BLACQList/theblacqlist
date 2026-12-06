import type { ReactNode } from 'react'
import type { ChapterData } from '../model'
import { Facts, Img } from '../parts'
import { HeroActions, type HeroLink } from './HeroActions'

export interface HeroNumber {
  value: number
  label: string
  suffix?: string
}

/**
 * What the menu chapter's items are called in the numbers strip, from the
 * chapter's nav word (ticket 324 names it by family): a restaurant counts
 * Menu Items, a shop Products, a barber Services.
 */
const COUNT_WORDS: Record<string, [string, string]> = {
  Menu: ['Menu Item', 'Menu Items'],
  Products: ['Product', 'Products'],
  Packages: ['Package', 'Packages'],
  Gatherings: ['Gathering', 'Gatherings'],
  Partnerships: ['Partnership', 'Partnerships'],
  Offerings: ['Offering', 'Offerings'],
}

/**
 * The numbers a page can show under a Side by Side hero, from its own data:
 * the year it started, how many items its menu chapter lists, how many places
 * it has. Only what the page has; none at all hides the strip.
 */
export function liveHeroNumbers(data: ChapterData): {
  founded: number | null
  nums: HeroNumber[]
} {
  const nums: HeroNumber[] = []
  const items = data.menu.reduce((n, g) => n + g.items.length, 0)
  const nav = data.chapters.find((c) => c.id === 'menu')?.nav ?? ''
  const [one, many] = COUNT_WORDS[nav] ?? ['Service', 'Services']
  if (items > 0) nums.push({ value: items, label: items === 1 ? one : many })
  const places = data.address.length > 0 ? 1 + data.locations.length : data.locations.length
  if (places > 1) nums.push({ value: places, label: 'Locations' })
  return { founded: data.founded, nums }
}

/** The numbers strip. The rating lives in the facts row above it (F10). */
export function HeroNumbers({
  nums,
  founded,
  foundedLabel = 'Founded',
  label = 'In Numbers',
}: {
  nums: HeroNumber[]
  founded: number | null
  foundedLabel?: string
  label?: string
}) {
  if (!nums.length && !founded) return null
  const [first, ...rest] = nums
  const cell = (n: HeroNumber) => {
    const shown = `${n.value}${n.suffix ?? ''}`
    return (
      <div key={n.label}>
        {/* The count-up rewrites this number as it runs, so screen readers get
            the final figure from the label instead. */}
        <b aria-hidden="true" data-count={n.value} data-suf={n.suffix}>
          {shown}
        </b>
        <span>
          <span className="vh">{shown} </span>
          {n.label}
        </span>
      </div>
    )
  }
  return (
    <div className="p-nums" role="group" aria-label={label}>
      {first && cell(first)}
      {founded && (
        <div>
          <b>{founded}</b>
          <span>{foundedLabel}</span>
        </div>
      )}
      {rest.map(cell)}
    </div>
  )
}

/**
 * Side by Side (ticket 325, look `split`): the name, one line and a button
 * beside a photo, then a numbers strip. Best when people hire you. On phones
 * the photo sits on top. The Professional sample's hero.
 */
export function SplitHero({
  data,
  coverAlt,
  secondary,
  numbers,
}: {
  data: ChapterData
  coverAlt: string
  secondary: HeroLink | null
  /** The numbers strip; left out, the page's own (liveHeroNumbers). */
  numbers?: ReactNode
}) {
  const strip = numbers === undefined ? <HeroNumbers {...liveHeroNumbers(data)} /> : numbers
  return (
    <header className="p-hero" id="top" data-hero data-look="split">
      <div className="p-hero-text">
        <div className="p-id">
          {data.logo && <Img src={data.logo.src} alt="" width={48} height={48} priority />}
          <span className="label" style={{ color: 'var(--charcoal)' }}>
            {data.category}
          </span>
        </div>
        <h1 className="p-h1">{data.name}</h1>
        <p className="p-tag lede">{data.tagline}</p>
        <Facts data={data} />
        <HeroActions data={data} secondary={secondary} />
        {strip}
      </div>
      <figure className="p-hero-photo drift">
        {data.cover && <Img className="hero-img" src={data.cover.src} alt={coverAlt} priority />}
      </figure>
    </header>
  )
}
