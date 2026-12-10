import Image from 'next/image'
import Link from 'next/link'
import {
  Briefcase,
  CalendarDays,
  Handshake,
  Palette,
  ShoppingBag,
  Store,
  type LucideIcon,
} from 'lucide-react'
import { bannerPhotoFor } from '@/components/discovery/DiscoverBanner'
import { cn } from '@/lib/utils'
import { avenuesEyebrow, jobsTileLabel } from '@/lib/listings/jobEntryPoints'
import { PHOTO_FOCAL } from '@/lib/design/surfaces'
import { PRODUCTS_SERVICES_GROUPS, howYouGetItValues } from '@/lib/listings/howYouGetIt'

/**
 * The How You Get It values behind the two doors that are not a type
 * (ticket 322). app/page.tsx counts from these same lists, so the number on a
 * door and the page behind it cannot disagree.
 */
export const BRICK_DOOR_VALUES = howYouGetItValues(['visit'])
export const PRODUCTS_DOOR_VALUES = howYouGetItValues(PRODUCTS_SERVICES_GROUPS)

export interface AvenueCounts {
  brick: number
  products: number
  professionals: number
  creatives: number
  events: number
  /**
   * Open roles. Left off entirely while Jobs is covered, which is what keeps the
   * tile hidden; `null` means the count read failed.
   */
  jobs?: number | null
}

interface Props {
  counts: AvenueCounts
}

interface Avenue {
  key: keyof AvenueCounts
  label: string
  verb: string
  href: string
  icon: LucideIcon
  /** The DiscoverBanner key whose frame this tile shows. */
  banner: string
}

// The founder's six categories, verbatim. [Decision — founder, 2026-12-06,
// ticket 322] The six keep their names and art; only where they land changed.
// Brick & Mortar and Products & Services open Businesses with a How You Get It
// filter set (Visit Them; They Come to You + Online & Shipped), Professionals
// opens Businesses with its collection chip, Creatives opens the Creators tab
// (ticket 326: photographers, designers, artists, musicians, dancers, writers
// and creators), and Events opens the Events tab. app/page.tsx counts each
// door the way its page searches (lib/listings/homeDoors.ts).
const AVENUES: Avenue[] = [
  {
    key: 'brick',
    label: 'Brick & Mortar',
    verb: 'shops & storefronts',
    href: `/discover?location_type=${BRICK_DOOR_VALUES.join(',')}`,
    icon: Store,
    banner: 'business',
  },
  {
    key: 'products',
    label: 'Products & Services',
    verb: 'shop & book',
    href: `/discover?location_type=${PRODUCTS_DOOR_VALUES.join(',')}`,
    icon: ShoppingBag,
    banner: 'service_provider',
  },
  { key: 'professionals', label: 'Professionals', verb: 'consult & advise', href: '/discover?type=professional', icon: Briefcase, banner: 'professional' },
  { key: 'creatives', label: 'Creatives', verb: 'commission & collect', href: '/discover?tab=creators', icon: Palette, banner: 'creative' },
  { key: 'events', label: 'Events', verb: 'pull up', href: '/discover?tab=events', icon: CalendarDays, banner: 'event' },
  { key: 'jobs', label: 'Jobs', verb: 'find your next role', href: '/jobs', icon: Handshake, banner: 'job' },
]

/** Two-across on phones, three on tablets, one row from lg in a max-w-7xl row. */
const TILE_SIZES = '(max-width: 767px) 50vw, (max-width: 1023px) 50vw, 260px'

/**
 * Grid placement for the tiles that are showing. With five, phones would leave
 * a lone tile and tablets a hole, so the last tile spans the phone row and the
 * tablet row is 3 + 2 on a six-column track (3 x span 2, then 2 x span 3). From
 * lg it is one row, one column per tile.
 */
function tileSpan(index: number, total: number): string {
  const lastOnPhone = total % 2 === 1 && index === total - 1
  const onSecondTabletRow = total === 5 && index >= 3
  return cn(
    lastOnPhone && 'col-span-2',
    onSecondTabletRow ? 'md:col-span-3' : 'md:col-span-2',
    'lg:col-span-1'
  )
}

const SCRIM =
  'linear-gradient(to top, rgba(8,8,10,0.92) 0%, rgba(8,8,10,0.72) 45%, rgba(8,8,10,0.2) 100%)'

/**
 * The Avenues — one list, six avenues (Living Commerce Index breadth
 * section, named for the historic Black business districts). Sits directly
 * under the hero: every kind of Black enterprise gets a named way in.
 *
 * Each tile shows the same frame that heads its bin on /discover, so the
 * picture on the tile is the picture the click lands on [Decision — founder,
 * 2026-10-01]. This reverses the icon-only call of 2026-08-09. The frames sit
 * faded at rest so the row still reads as six labels first, and come up to
 * near full strength on hover, focus, or press.
 *
 * The scrim is what keeps the type legible, not the fade. It runs from 0.92
 * black at the bottom edge, where the label and the gold line sit, to 0.2 at
 * the top, so the label's worst case is set by the scrim's alpha rather than by
 * whatever the photograph has behind it. Do not thin the bottom of it.
 *
 * Icons are `aria-hidden`: every tile already carries a visible text label, so
 * announcing the glyph would only duplicate it.
 */
export function TheAvenues({ counts }: Props) {
  // Jobs joins the row only when its count is present, i.e. when Jobs is open
  // [Decision: founder, 2026-10-30, ticket 154].
  const visible = AVENUES.filter((a) => a.key !== 'jobs' || counts.jobs !== undefined)

  return (
    <section aria-labelledby="avenues-heading" className="bg-off-white py-10 md:py-12">
      <div className="max-w-7xl mx-auto w-full px-5 md:px-8 lg:px-10">
        <p className="font-subhead text-xs font-bold uppercase tracking-[0.12em] text-amber mb-1.5">
          {avenuesEyebrow(visible.length)}
        </p>
        <h2 id="avenues-heading" className="sr-only">
          Explore by kind of business
        </h2>

        <div
          className={cn(
            'grid grid-cols-2 md:grid-cols-6 gap-2.5 mt-3',
            visible.length === 5 ? 'lg:grid-cols-5' : 'lg:grid-cols-6'
          )}
        >
          {visible.map((avenue, index) => {
            const span = tileSpan(index, visible.length)
            const Icon = avenue.icon
            const count = counts[avenue.key]
            const photo = bannerPhotoFor(avenue.banner)

            return (
              <Link
                key={avenue.key}
                href={avenue.href}
                className={cn(
                  'group relative flex flex-col justify-end min-h-[120px] md:min-h-[136px] rounded-xl bg-deep-bg p-4 overflow-hidden',
                  span,
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'
                )}
              >
                {photo && (
                  <Image
                    src={photo}
                    alt=""
                    fill
                    sizes={TILE_SIZES}
                    className={cn(
                      'object-cover opacity-30 transition-opacity duration-300 ease-out motion-reduce:transition-none',
                      'group-hover:opacity-90 group-focus-visible:opacity-90 group-active:opacity-90',
                      PHOTO_FOCAL[photo]
                    )}
                  />
                )}
                <span aria-hidden="true" className="absolute inset-0" style={{ background: SCRIM }} />
                <Icon
                  size={20}
                  strokeWidth={1.5}
                  aria-hidden="true"
                  className="relative mb-auto text-gold/80 group-hover:text-light-gold transition-colors duration-150"
                />
                <span className="relative font-headline text-[17px] text-white leading-tight group-hover:text-light-gold transition-colors duration-150">
                  {avenue.label}
                </span>
                <span className="relative font-subhead text-[11px] font-semibold text-gold mt-0.5">
                  {avenue.key === 'jobs'
                    ? jobsTileLabel(count ?? null)
                    : `${avenue.verb}${count && count > 0 ? ` · ${count.toLocaleString()}` : ''}`}
                </span>
              </Link>
            )
          })}
        </div>
      </div>
    </section>
  )
}
