import type { ReactNode } from 'react'
import Image from 'next/image'
import { cn } from '@/lib/utils'

/** A soft grey tag beside the quiet status pill: level, event, partners, identity. */
export const CARD_TAG =
  'inline-flex min-h-[26px] items-center gap-1 rounded-full bg-[#ECEBEF] px-2.5 py-0.5 font-subhead text-[13px] font-medium leading-tight text-ink'

/** View Page: the card's one outlined pill, 44px tall. */
export const CARD_VIEW_PAGE =
  'relative z-10 inline-flex min-h-11 items-center whitespace-nowrap rounded-full border border-ground px-5 font-body text-sm font-semibold text-ground transition-colors hover:bg-ground hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ground'

export const CARD_EYEBROW =
  'font-subhead text-[13px] font-semibold uppercase leading-[1.35] tracking-[0.08em] text-amber'

export interface CardPicture {
  src: string
  unoptimized?: boolean
}

interface Props {
  /** The owner's cover, or null: nothing stands in for a missing one. */
  cover: CardPicture | null
  /** Only a claimed page has one (see lib/listings/logo.ts). */
  logo: CardPicture | null
  /**
   * stack = Discover's grid: from 640px up a cover card is two rows tall and
   * its cover grows to fill, up to a square. fixed = one height, for the map.
   */
  coverFit: 'stack' | 'fixed'
  sizes: string
  priority?: boolean
  /** Featured or Sponsored. On the cover, or above the category without one. */
  badge?: ReactNode
  category?: ReactNode
  name: ReactNode
  /** Place, distance, date: quiet lines under the name. */
  facts?: ReactNode
  tags?: ReactNode
  description?: string | null
  save?: ReactNode
  actions?: ReactNode
  /** Why this place is here (ticket 443). Just above the actions. */
  reason?: ReactNode
  /** A card in a Discover row (443): the caller sets one height, so the tags keep to one line, and the words to two, or three with no tags. */
  short?: boolean
  className?: string
  listingId?: string
  children?: ReactNode
}

/**
 * The card (ticket 436, founder pick Blend 1, 2026-12-22): cover on top, logo
 * by the name. A business with neither gets a short tidy card. Presentation
 * only, so Discover (server) and the map (client) draw the same thing.
 *
 * Under 330px of card width the category runs above the logo row and the logo
 * is 44px (Creative, C1). The logo is decorative because the name is beside it,
 * and no picture is described here because owners have not described them (C3).
 */
export function CoverLogoCard({
  cover,
  logo,
  coverFit,
  sizes,
  priority = false,
  badge,
  category,
  name,
  facts,
  tags,
  description,
  save,
  actions,
  reason,
  short = false,
  className,
  listingId,
  children,
}: Props) {
  return (
    <article
      data-listing-id={listingId}
      data-card={cover ? (logo ? 'cover-logo' : 'cover') : logo ? 'logo' : 'plain'}
      className={cn(
        '@container relative flex h-full flex-col overflow-hidden rounded-2xl border border-[#E7E6EB] bg-white text-left',
        className
      )}
    >
      {children}
      {cover && (
        <div
          className={cn(
            'relative h-[188px] w-full shrink-0 bg-[#ECEBEF]',
            coverFit === 'fixed'
              ? '@max-[300px]:h-[130px]'
              : // The cover takes the spare height, never taller than a square (C2).
                'max-sm:@max-[300px]:h-[130px] sm:h-0 sm:max-h-[100cqw] sm:min-h-[200px] sm:flex-[1000_1_200px]'
          )}
        >
          <Image
            src={cover.src}
            unoptimized={cover.unoptimized}
            alt=""
            fill
            priority={priority}
            sizes={sizes}
            className="object-cover"
          />
          {badge && <div className="absolute left-3 top-3 z-10">{badge}</div>}
        </div>
      )}

      <div className="flex flex-auto flex-col p-4 @max-[330px]:p-3.5">
        {badge && !cover && <div className="mb-2">{badge}</div>}
        <div
          className={cn(
            'grid items-start',
            logo
              ? "grid-cols-[auto_minmax(0,1fr)_auto] gap-x-3 [grid-template-areas:'logo_eye_save''logo_text_save'] [grid-template-rows:auto_1fr] @max-[330px]:[grid-template-areas:'eye_eye_save''logo_text_text']"
              : "grid-cols-[minmax(0,1fr)_auto] [grid-template-areas:'eye_save''text_save'] [grid-template-rows:auto_1fr]"
          )}
        >
          <div className="min-w-0 [grid-area:eye]">{category}</div>
          {logo && (
            <span className="relative block size-[52px] overflow-hidden rounded-[10px] border border-[#E7E6EB] bg-white [grid-area:logo] @max-[330px]:mt-2 @max-[330px]:size-11">
              <Image
                src={logo.src}
                unoptimized={logo.unoptimized}
                alt=""
                fill
                sizes="52px"
                className="object-contain p-0.5"
              />
            </span>
          )}
          <div className={cn('min-w-0 [grid-area:text]', logo && '@max-[330px]:mt-1.5')}>
            {name}
            {facts}
          </div>
          {save && (
            <div
              className={cn(
                'relative z-10 -mr-3 -mt-2.5 [grid-area:save]',
                logo && '@max-[330px]:-mb-[18px]'
              )}
            >
              {save}
            </div>
          )}
        </div>
        {tags && (
          <div className={cn('mt-2 flex flex-wrap gap-1.5 empty:hidden', short && 'peer h-[26px] shrink-0 overflow-hidden')}>
            {tags}
          </div>
        )}
        {description && (
          <p
            className={cn(
              'mt-2',
              short ? 'line-clamp-3 shrink-0 peer-not-empty:line-clamp-2' : 'line-clamp-3',
              'font-subhead text-sm leading-normal text-[#403F42]'
            )}
          >
            {description}
          </p>
        )}
        {reason && <div className="mt-auto pt-2.5">{reason}</div>}
        {actions && (
          <div className={cn(!reason && 'mt-auto', 'flex flex-wrap items-center justify-between gap-x-3 pt-3')}>
            {actions}
          </div>
        )}
      </div>
    </article>
  )
}
