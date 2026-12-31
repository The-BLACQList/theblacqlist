import type { EntityPageData } from '@/types'
import { getEntityCtaLabel } from '@/components/entity-page/templates/cta'
import type { ChapterDef, Photo } from './model'
import { STOREFRONT_PRESET, photoKey, storefrontPlacedSrcs, type StorefrontPreset } from './presets'
import {
  familyFor,
  galleryNames,
  visitNames,
  type Family,
  type MiddleChapter,
} from '@/lib/entity-page/category-sections'
import { placeLabel } from '@/lib/listings/place'

/**
 * The Storefront preset for a real listing (ticket 231). The sample pages take
 * their photos, glance line and chapter list from presets.ts; a live listing
 * builds the same shape from its own data. Chapters with nothing to show drop
 * out of the page and the nav.
 *
 * Ticket 324 (founder pick 3A, 2026-12-06): the chapter names and their order
 * follow the listing's category family, and Visit is named for how people get
 * there (lib/entity-page/category-sections.ts). The only owner setting is the
 * look (ticket 325); the sections are never the owner's to pick.
 */

/** The listing's gallery minus the cover, without repeats, in gallery order. */
function spare(entity: EntityPageData): Photo[] {
  const seen = new Set<string>()
  if (entity.cover_image_path) seen.add(photoKey(entity.cover_image_path))
  const out: Photo[] = []
  for (const g of entity.images) {
    const key = photoKey(g.src)
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ src: g.src, alt: g.alt })
  }
  return out
}

/** "Est. 2014" and the first attribute values, three at most. */
function glanceFor(entity: EntityPageData): string[] {
  const out: string[] = []
  const year = entity.details.founded_year
  if (year) out.push(`Est. ${year}`)
  for (const a of entity.attributes) {
    for (const v of a.values) {
      if (out.length >= 3) return out
      out.push(v.name)
    }
  }
  return out
}

/** The Visit chapter's second band, in the sample's words, for the parts this listing has. */
function findLede(entity: EntityPageData): string {
  const parts = [
    entity.locations?.length ? 'visit another location' : null,
    entity.findUsAt?.length ? 'find us in local shops' : null,
    entity.orderLinks?.length ? 'order for delivery' : null,
  ].filter((x): x is string => x !== null)
  if (!parts.length) return ''
  const text = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} or ${parts.at(-1)}` : parts[0]!
  return `${text[0]!.toUpperCase()}${text.slice(1)}.`
}

/** The listing's family, from its category and, when known, the category's group. */
export function listingFamily(
  entity: Pick<EntityPageData, 'entity_type' | 'category'>,
  groupSlug?: string | null
): Family {
  return familyFor({
    categorySlug: entity.category?.slug ?? null,
    groupSlug,
    entityType: entity.entity_type,
  })
}

export function liveStorefrontPreset(
  entity: EntityPageData,
  opts: { groupSlug?: string | null } = {}
): StorefrontPreset {
  const d = entity.details
  const photos = spare(entity)
  const at = (i: number) => photos[i] ?? null
  const fam = listingFamily(entity, opts.groupSlug)

  const hasVisit = Boolean(
    d.address ||
    d.hours ||
    entity.locations?.length ||
    entity.findUsAt?.length ||
    entity.orderLinks?.length
  )
  const hasServices = Boolean(d.services?.length)
  const hasDeals = Boolean(entity.deals?.length)

  // Ticket 233: every photo shows once. The slots below take the first
  // photos; the menu photo only when a menu shows. The gallery gets the rest,
  // and drops out (page and nav) when nothing is left and there are no videos.
  const duo = [at(0), at(1)].filter((p): p is Photo => p !== null)
  const interludes: StorefrontPreset['interludes'] = [at(2), at(4), at(5)]
  const menuPhoto = hasServices ? at(3) : null
  const placed = storefrontPlacedSrcs(
    { duo, interludes, menuPhoto },
    entity.cover_image_path,
    hasServices
  )
  const photosLeft = entity.images.some((g) => !placed.has(photoKey(g.src)))
  const hasGallery = photosLeft || Boolean(d.videos?.length)

  const visit = visitNames(entity.location_type)
  const middle: Record<MiddleChapter, ChapterDef | null> = {
    visit: hasVisit ? { id: 'visit', nav: visit.nav, title: visit.title, jump: visit.jump } : null,
    menu: hasServices
      ? { id: 'menu', ...fam.offer }
      : hasDeals
        ? // Deals but no menu: the chapter is just the offers, named for them.
          { id: 'menu', nav: 'Offers', title: 'Offers' }
        : null,
    gallery: hasGallery
      ? photosLeft
        ? { id: 'gallery', ...galleryNames(fam) }
        : { id: 'gallery', nav: 'Videos', title: 'Videos' }
      : null,
  }

  const chapters: ChapterDef[] = [
    { id: 'welcome', ...(fam.welcome ?? { nav: 'Welcome', title: 'Welcome' }) },
    ...fam.order.map((id) => middle[id]).filter((c): c is ChapterDef => c !== null),
    { id: 'reviews', nav: 'Reviews', title: 'Reviews' },
    { id: 'more', nav: 'More', title: 'More' },
  ]

  return {
    chapters,
    aspect: {},
    glance: glanceFor(entity),
    neighbourhood: placeLabel(entity) ?? '',
    cta: getEntityCtaLabel(entity),
    // The hero photo is decorative here: the name and story sit right on it.
    coverAlt: '',
    duo,
    interludes,
    menuPhoto,
    offersLede: 'Current offers from the business.',
    booking: { title: '', facts: [], action: '' },
    findLede: findLede(entity),
    map: STOREFRONT_PRESET.map,
  }
}
