import Link from 'next/link'
import type { Route } from 'next'
import { MessageCircle, Star } from 'lucide-react'
import { StatusBadge } from '@/components/ui/status-badge'
import { OwnershipBadge } from '@/components/ui/ownership-badge'
import { SaveButton } from '@/components/entity-page/SaveButton'
import { ShareButton } from '@/components/entity-page/ShareButton'
import { CoverImage } from '@/components/media/CoverImage'
import { listingPlace, placeLabel } from '@/lib/listings/place'
import { cn } from '@/lib/utils'
import { isFeatureEnabled } from '@/lib/env'
import { ownershipOneLiner, shownOwnershipLabel } from '@/lib/constants/listing'
import type { EntityPageData } from '@/types'
import { resolveEntityCover } from '@/lib/listings/exampleAssets'
import type { EntityRenderMode } from '@/lib/entity-page/template'
import { EntityLogo } from '@/components/entity-page/EntityLogo'
import { SectionMark } from '@/components/entity-page/SectionMark'
import { EntityFactsLine } from '@/components/entity-page/EntityFactsLine'
import { factsFor } from '@/lib/listings/facts'
import { categoryFilterHref, levelFilterHref } from '@/lib/listings/url'
import { levelPill, extraLevelLabels } from '@/lib/listings/levels'
import {
  getCtaHref,
  getEntityCtaLabel,
  getSecondaryMessageHref,
  isMessagingUnavailable,
} from '@/components/entity-page/templates/cta'
import { OpenStatus } from '@/components/entity-page/templates/OpenStatus'
import { ContactLink } from '@/components/entity-page/ContactLink'
import { isRoleClosed } from '@/lib/listings/jobPosting'
import { messageButtonLabel, postingKind } from '@/lib/messaging/postings'
import { bucketLabel } from '@/lib/featured/buckets'

/**
 * One hero per template. `professional` and `creative` are the two Living
 * Commerce Index archetypes; `storefront`, `event` and `job` were added when
 * every listing type moved onto the template system (PR 6) and the old
 * EntityPageHero was retired.
 */
export type TemplateHeroVariant = 'professional' | 'creative' | 'storefront' | 'event' | 'job'

interface Props {
  entity: EntityPageData
  initialSaved?: boolean
  /** professional = P-A Immersive Microsite; creative = C-B Cover Story */
  variant: TemplateHeroVariant
  /**
   * 'example' (ticket 184) resolves repo assets as covers and makes Save and
   * Share inert — they look the same and call nothing. Defaults to 'live'.
   */
  mode?: EntityRenderMode
}

// Only events and jobs keep a type pill; every other type is covered by the
// category chip (founder decision 2026-10-16).
const TYPE_PILL_LABELS: Record<string, string> = {
  event: 'Event',
  job: 'Job',
}

// The hero gets shorter as the page below it gets more utilitarian: a portfolio
// cover earns the full viewport, a job posting does not.
const MIN_HEIGHTS: Record<TemplateHeroVariant, string> = {
  creative: 'min-h-[420px] md:min-h-[74vh]',
  professional: 'min-h-[360px] md:min-h-[62vh]',
  storefront: 'min-h-[360px] md:min-h-[58vh]',
  event: 'min-h-[340px] md:min-h-[52vh]',
  job: 'min-h-[320px] md:min-h-[46vh]',
}

const HEADING_SIZES: Record<TemplateHeroVariant, string> = {
  creative: 'text-[38px] md:text-[56px] lg:text-[64px]',
  professional: 'text-[32px] md:text-[44px] lg:text-[52px]',
  storefront: 'text-[32px] md:text-[44px] lg:text-[52px]',
  event: 'text-[30px] md:text-[40px] lg:text-[46px]',
  job: 'text-[28px] md:text-[38px] lg:text-[42px]',
}

/**
 * Immersive photographic hero for every listing template.
 * Full-bleed cover (or the designed F-1 fallback), badges, name, tagline,
 * and the business-defined CTA inside the hero. The CTA keeps id="hero-cta"
 * so EntityQuickActionBar's IntersectionObserver continues to work.
 */
export function TemplateHero({ entity, initialSaved = false, variant, mode = 'live' }: Props) {
  const isCreative = variant === 'creative'
  const inert = mode === 'example'
  // One Quiet Pill (ticket 435).
  const quiet = isFeatureEnabled('discoverRefresh')
  const labelMeaning = ownershipOneLiner(entity.ownership_label)
  // Events and jobs have no opening hours and no "is it open right now?"
  // question to answer — OpenStatus would render an empty promise there.
  const showOpenStatus = variant !== 'event' && variant !== 'job'
  // Facts line (ticket 189): only business templates have a founding year or price band.
  const facts = showOpenStatus ? factsFor(entity.details) : []
  const cover = resolveEntityCover(entity.cover_image_path, entity.entity_type, entity.id, mode)
  const ctaLabel = getEntityCtaLabel(entity)
  // A job past its closing date offers no apply button; the page says so instead.
  const jobClosed = entity.entity_type === 'job' && isRoleClosed(entity.job?.closes_at)
  const ctaHref = jobClosed ? null : getCtaHref(entity)
  // In-app messaging (2026-11-13): a closed inbox shows a quiet "Not accepting
  // messages" in place of the button, and a claimed listing whose main CTA is
  // something else gets a secondary "Message" button.
  const messagingClosed = !jobClosed && isMessagingUnavailable(entity)
  // A closed role still links an existing thread ("View messages"), never a new one.
  const messageHref =
    jobClosed && entity.messaging?.mode !== 'thread' ? null : getSecondaryMessageHref(entity)
  const messageLabel = messageButtonLabel(entity.messaging?.mode, postingKind(entity.entity_type))
  // Extra buttons by plan (part B), already capped and resolved by the page read.
  const extraButtons = entity.buttons ?? []
  const typePill = TYPE_PILL_LABELS[entity.entity_type as string]
  // Creatives already carry the category as the gold eyebrow, so they get no chip.
  const categoryHref = isCreative ? null : categoryFilterHref(entity.category)
  // Grower, Maker or Supplier only; Shop or Service goes unsaid. Extras read
  // "Also: ...". Dropped by key, not by its label, so a renamed label (ticket
  // 327) can never let "Also: Shop or Service" through.
  const levelText = isCreative ? null : levelPill(entity.primary_level)
  const levelHref = levelFilterHref(entity.primary_level)
  const alsoLevels = isCreative
    ? []
    : extraLevelLabels((entity.extra_levels ?? []).filter((l) => l !== 'local'))
  // When the chip shows the category, the line under the name keeps the city only.
  const place = placeLabel(entity)
  const locationLine = [
    categoryHref ? null : entity.category?.name,
    place,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div
      className={cn(
        'relative w-full overflow-hidden bg-deep-bg flex items-end',
        MIN_HEIGHTS[variant],
        // The one surviving piece of EntityPageHero's tier ladder. Its three
        // steps (360 / 400 / 560) collapsed to a single premium bump: the
        // standard step was an 11% difference nobody could see.
        variant === 'storefront' && entity.tier === 'premium' && 'md:min-h-[70vh]'
      )}
    >
      <CoverImage
        src={cover.src}
        alt=""
        name={entity.name}
        categoryName={entity.category?.name}
        seed={entity.id}
        priority
        quality={90}
        scrim={cover.src ? 'bottom' : 'none'}
        fallbackSize="hero"
        fallbackPlacement="aside"
      />

      {/* Ported from EntityPageHero — the only place is_featured surfaces on a
          listing page. Deleting that component without this was a silent
          regression on every featured storefront. Featured is earned weekly,
          never bought (ticket 124); the "why" line sits under the badges. */}
      {entity.is_featured && (
        <div className="absolute top-4 right-4 md:top-6 md:right-6 z-10">
          <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-gold text-brand-black font-subhead text-xs font-semibold leading-none">
            Featured this week
          </span>
        </div>
      )}

      {/* With no cover the monogram sits on the right (ticket 232), so the text
          stops short of it on tablet and desktop. */}
      <div
        data-hero-content=""
        className={cn(
          'relative z-10 w-full max-w-7xl mx-auto px-5 md:px-8 lg:px-10 pt-24 pb-9 md:pb-10',
          !cover.src && 'md:pr-[34%] lg:pr-[34%]'
        )}
      >
        {isCreative && entity.category?.name && (
          <p className="font-subhead text-xs md:text-[13px] font-bold uppercase tracking-[0.22em] text-gold mb-2.5">
            {entity.category.name}
          </p>
        )}

        <div className="flex items-center gap-2 flex-wrap mb-3">
          {categoryHref && entity.category?.name && (
            <Link
              href={categoryHref as Route}
              aria-label={`More in ${entity.category.name}`}
              className="relative inline-flex items-center h-[26px] px-2.5 rounded-full border border-off-white/40 font-subhead text-[12px] font-semibold text-off-white hover:bg-off-white/10 hover:border-off-white/70 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-off-white after:absolute after:-inset-y-2 after:inset-x-0 after:content-['']"
            >
              {entity.category.name}
            </Link>
          )}
          {levelText && levelHref && (
            <Link
              href={levelHref as Route}
              className="relative inline-flex items-center h-[26px] px-2.5 rounded-full border border-dashed border-off-white/40 font-subhead text-[12px] font-semibold text-off-white/90 hover:bg-off-white/10 hover:border-off-white/70 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-off-white after:absolute after:-inset-y-2 after:inset-x-0 after:content-['']"
            >
              {levelText}
            </Link>
          )}
          {alsoLevels.length > 0 && (
            <span className="font-subhead text-[12px] font-semibold text-off-white/80">
              Also: {alsoLevels.join(', ')}
            </span>
          )}
          <OwnershipBadge
            label={entity.ownership_label}
            entityType={entity.entity_type}
            size="small"
          />
          {/* Unclaimed stays in the trust panel, next to "Claim this listing". */}
          {entity.trust_tier !== 'unclaimed' && (
            <StatusBadge
              tier={entity.trust_tier}
              size="small"
              explain
              quiet={quiet}
              className={
                quiet && entity.trust_tier === 'certified' ? 'border border-off-white/40' : undefined
              }
            />
          )}
          {typePill && (
            <span className="inline-flex items-center h-[26px] px-2.5 rounded-full border border-off-white/40 font-subhead text-[12px] font-semibold text-off-white">
              {typePill}
            </span>
          )}
        </div>

        {/* What the label means, in the approved words [Decision — founder,
            2026-10-15: simplicity pass P3]. Visible text, not a tooltip. */}
        {labelMeaning && (
          <p className="font-body text-xs md:text-[13px] text-off-white/85 mb-3 max-w-xl">
            <span className="font-semibold">{shownOwnershipLabel(entity.ownership_label)}:</span>{' '}
            {labelMeaning}{' '}
            <Link
              href="/about#who-we-feature"
              className="font-semibold text-light-gold underline underline-offset-2 hover:text-white"
            >
              What This Means
            </Link>
          </p>
        )}

        {entity.is_featured && entity.featured_bucket && (
          <p className="font-body text-xs md:text-[13px] text-off-white/85 mb-3 max-w-xl">
            Earned by the most saves, reviews, shares and visits among{' '}
            {bucketLabel(entity.featured_bucket)} this week.{' '}
            <Link
              href="/how-ranking-works#featured"
              className="underline underline-offset-2 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            >
              How Featured works
            </Link>
          </p>
        )}

        {/* Logo beside the name (ticket 184; the live loader sets `logo` in 185).
            Stacked on phones, a row from md up. */}
        <div className="flex flex-col items-start gap-3 md:flex-row md:items-center md:gap-5">
          {entity.logo && (
            <SectionMark id="logo">
              <EntityLogo logo={entity.logo} name={entity.name} />
            </SectionMark>
          )}
          <h1
            className={cn(
              'font-headline text-white leading-tight text-balance',
              HEADING_SIZES[variant]
            )}
          >
            {entity.name}
          </h1>
        </div>

        {entity.job?.hiring && (
          <p className="font-body text-base md:text-lg text-off-white/90 mt-2">
            at{' '}
            <Link
              href={entity.job.hiring.url as Route}
              className="font-semibold text-white underline underline-offset-2 hover:text-light-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            >
              {entity.job.hiring.name}
            </Link>
          </p>
        )}

        {!isCreative && locationLine && (
          <p className="flex items-center gap-3 flex-wrap font-body text-sm md:text-[15px] text-off-white/90 mt-2">
            {locationLine}
            {showOpenStatus && (
              <OpenStatus
                hours={entity.details.hours}
                overrides={entity.hoursOverrides}
                surface="dark"
              />
            )}
          </p>
        )}
        {isCreative && place && (
          <p className="flex items-center gap-3 flex-wrap font-body text-sm md:text-[15px] text-off-white/90 mt-2">
            {place}
            <OpenStatus
              hours={entity.details.hours}
              overrides={entity.hoursOverrides}
              surface="dark"
            />
          </p>
        )}

        {facts.length > 0 && (
          <SectionMark id="facts">
            <EntityFactsLine facts={facts} className="mt-2" />
          </SectionMark>
        )}

        <span className="blacq-hero-rule mt-3" aria-hidden="true" />

        {entity.tagline && (
          <p className="font-body text-base md:text-[17px] text-off-white/90 max-w-2xl mt-2">
            {entity.tagline}
          </p>
        )}

        {entity.avg_rating !== null && entity.review_count > 0 && (
          <div
            className="flex items-center gap-1.5 mt-3"
            aria-label={`${entity.avg_rating.toFixed(1)} out of 5 stars from ${entity.review_count} reviews`}
          >
            {Array.from({ length: 5 }, (_, i) => (
              <Star
                key={i}
                className={cn(
                  'size-4',
                  i < Math.round(entity.avg_rating!)
                    ? 'fill-amber-gold text-gold'
                    : 'fill-transparent text-white/30'
                )}
                aria-hidden="true"
              />
            ))}
            <span className="font-subhead text-sm font-semibold text-white/90 ml-0.5">
              {entity.avg_rating.toFixed(1)}
            </span>
            <span className="font-body text-xs text-white/60">({entity.review_count})</span>
          </div>
        )}

        <div className="flex items-center gap-3 flex-wrap mt-6">
          {/* id="hero-cta" is EntityQuickActionBar's IntersectionObserver target;
              the bar no-ops when the element is absent (no real CTA destination) */}
          {ctaHref && (
            <ContactLink
              id="hero-cta"
              href={ctaHref}
              listingId={entity.id}
              source="hero"
              className="inline-flex items-center justify-center h-12 px-7 rounded-full bg-gold hover:bg-light-gold text-brand-black font-subhead font-bold text-sm transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold min-w-[140px]"
            >
              {ctaLabel}
            </ContactLink>
          )}

          {extraButtons.map((b) => (
            <ContactLink
              key={b.id}
              href={b.href}
              listingId={entity.id}
              source="hero"
              className="inline-flex items-center justify-center h-12 px-6 rounded-full border border-off-white/40 bg-off-white/10 hover:bg-off-white/20 text-white font-subhead font-bold text-sm backdrop-blur-sm transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            >
              {b.label}
            </ContactLink>
          ))}

          {messagingClosed && (
            <span
              aria-disabled="true"
              className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-full border border-off-white/30 bg-off-white/5 text-off-white/70 font-subhead font-semibold text-sm backdrop-blur-sm cursor-not-allowed"
            >
              <MessageCircle className="size-4" aria-hidden="true" />
              Not accepting messages
            </span>
          )}

          {messageHref && (
            <a
              href={messageHref}
              className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-full border border-off-white/40 bg-off-white/10 hover:bg-off-white/20 text-white font-subhead font-bold text-sm backdrop-blur-sm transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            >
              <MessageCircle className="size-4" aria-hidden="true" />
              {messageLabel}
            </a>
          )}

          {isCreative && entity.images.length > 0 && (
            <a
              href="#portfolio"
              className="inline-flex items-center justify-center h-12 px-7 rounded-full border border-off-white/40 bg-off-white/10 hover:bg-off-white/20 text-white font-subhead font-bold text-sm backdrop-blur-sm transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            >
              View Portfolio
            </a>
          )}

          {/* Labelled variant + `surface`. `className` is sizing only here — a
              `bg-` class would override the saved state, which is exactly the
              bug this replaced. */}
          {/* `inert` (example mode) keeps both buttons visible and untouchable:
              nothing here may reach /api/saves or the analytics endpoint from a
              sample page. React 19 renders the attribute as a boolean. */}
          <span inert={inert || undefined} className="contents">
            <SaveButton
              listingId={entity.id}
              initialSaved={initialSaved}
              variant="pill"
              surface="hero"
              className="h-12 px-6"
            />

            {/* Also ported from EntityPageHero. Share was reachable from every
              storefront listing and from nowhere else once that hero went. */}
            <ShareButton
              listingName={entity.name}
              listingId={entity.id}
              listingSlug={entity.slug}
              cityName={listingPlace(entity)?.name}
              categoryName={entity.category.name}
              className="size-12 bg-white/20 hover:bg-white/30 text-white backdrop-blur-sm"
              iconClassName="size-5"
            />
          </span>
        </div>
      </div>
    </div>
  )
}
