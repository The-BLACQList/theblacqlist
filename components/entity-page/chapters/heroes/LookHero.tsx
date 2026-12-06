import type { ReactNode } from 'react'
import type { PageLook } from '@/lib/entity-page/category-sections'
import type { ChapterDef } from '../model'
import { visitJump } from '../model'
import { CoverHero } from './CoverHero'
import type { HeroLink } from './HeroActions'
import { PhotoHero } from './PhotoHero'
import { SplitHero } from './SplitHero'
import type { ChapterData } from '../model'

/**
 * "See the Work", "See the Gallery", "See Services and Prices": a jump to a
 * chapter, in Title Case.
 */
export function seeLabel(title: string): string {
  if (title === 'Gallery' || title === 'Videos') return `See the ${title}`
  return `See ${title.replace(/^The /, 'the ')}`
}

/**
 * The hero's second button for a look (ticket 325): Big Cover jumps to Visit,
 * Side by Side to the services, Photo First to the work. When the page has no
 * such chapter, Visit; when it has no Visit either, nothing.
 */
export function heroSecondary(look: PageLook, chapters: ChapterDef[]): HeroLink | null {
  const find = (...ids: string[]) => chapters.find((c) => ids.includes(c.id))
  const visit = find('visit')
  const visitLink = visit ? { href: '#visit', label: visitJump(chapters) } : null
  if (look === 'split') {
    const c = find('menu', 'services')
    if (c) return { href: `#${c.id}`, label: seeLabel(c.title) }
  }
  if (look === 'photo') {
    const c = find('gallery', 'work')
    if (c) return { href: `#${c.id}`, label: seeLabel(c.title) }
  }
  return visitLink
}

/** The hero for a look. Every look renders inside any chapters body. */
export function LookHero({
  look,
  data,
  coverAlt,
  secondary,
  numbers,
}: {
  look: PageLook
  data: ChapterData
  coverAlt: string
  secondary?: HeroLink | null
  /** Side by Side's numbers strip, for the samples; real pages build their own. */
  numbers?: ReactNode
}) {
  const link = secondary === undefined ? heroSecondary(look, data.chapters) : secondary
  if (look === 'split')
    return <SplitHero data={data} coverAlt={coverAlt} secondary={link} numbers={numbers} />
  if (look === 'photo') return <PhotoHero data={data} coverAlt={coverAlt} secondary={link} />
  return <CoverHero data={data} coverAlt={coverAlt} secondary={link} />
}
