import { isFeatureEnabled } from '@/lib/env'
import { listingMark } from '@/lib/map/listingMark'
import type { EntityTemplateProps } from '@/lib/entity-page/template'
import { Reveal } from '@/components/motion/Reveal'
import { TemplateHero } from '@/components/entity-page/templates/TemplateHero'
import {
  EntityAnchorTabs,
  type AnchorTab,
} from '@/components/entity-page/templates/EntityAnchorTabs'
import { TemplateInfoRail } from '@/components/entity-page/templates/TemplateInfoRail'
import { TemplateSectionHeading } from '@/components/entity-page/templates/TemplateSectionHeading'
import { PortfolioReel } from '@/components/entity-page/templates/PortfolioReel'
import { TemplateCapabilities } from '@/components/entity-page/templates/TemplateCapabilities'
import { TemplateStory } from '@/components/entity-page/templates/TemplateStory'
import { TemplateTrustPanel } from '@/components/entity-page/templates/TemplateTrustPanel'
import { TemplateInquiryBand } from '@/components/entity-page/templates/TemplateInquiryBand'
import { EntityLinks } from '@/components/entity-page/EntityLinks'
import { EntityAttributes } from '@/components/entity-page/EntityAttributes'
import { EntityFaqSection } from '@/components/entity-page/EntityFaqSection'
import { EntityDeals } from '@/components/entity-page/EntityDeals'
import { EntityOrderOn } from '@/components/entity-page/EntityOrderOn'
import { EntityFindUsAt } from '@/components/entity-page/EntityFindUsAt'
import { EntityAtAGlance } from '@/components/entity-page/EntityAtAGlance'
import { EntityMediaGallery } from '@/components/entity-page/EntityMediaGallery'
import { EntityVideoSection } from '@/components/entity-page/EntityVideoSection'
import { EntityUpcomingEvents } from '@/components/entity-page/EntityUpcomingEvents'
import { EntityHiringBlock } from '@/components/entity-page/EntityHiringBlock'
import { EntityLocationsSection } from '@/components/entity-page/EntityLocationsSection'
import { EntityTeamSection } from '@/components/entity-page/EntityTeamSection'
import { EntityShopSection } from '@/components/entity-page/EntityShopSection'
import { EntityBookingSection } from '@/components/entity-page/EntityBookingSection'
import { SectionMark } from '@/components/entity-page/SectionMark'
import { EntityHighlightsSection } from '@/components/entity-page/EntityHighlightsSection'
import { EntityCredentialsSection } from '@/components/entity-page/EntityCredentialsSection'
import { EXAMPLE_BOOKING_NOTE } from '@/lib/entity-page/sections'
import { EntityPlatformActivity } from '@/components/entity-page/EntityPlatformActivity'
import { EntityReviewsSection } from '@/components/entity-page/EntityReviewsSection'
import { EntityRelatedDiscovery } from '@/components/entity-page/EntityRelatedDiscovery'

/**
 * Portfolio archetype — the C-B "Cover Story" template for creative
 * listings (Living Commerce Index proof page #2). Cover hero → sticky
 * tabs → portfolio reel → capabilities → story with sticky trust aside →
 * inquiry band → reviews → visit → related.
 */
export function CreativeTemplate({
  entity,
  initialSaved,
  userId,
  isOwner,
  hasReviewed,
  ownReview,
  mode = 'live',
}: EntityTemplateProps) {
  const hasPortfolio = entity.images.length > 0
  const hasCapabilities = entity.details.services.length > 0
  const hasStory = Boolean(entity.details.description?.trim())
  const hasShop = Boolean(entity.shop && entity.shop.items.length > 0)
  // The full gallery and the reel share one source; the name differs per template.
  const hasGallery = hasPortfolio

  const hasDeals = (entity.deals?.length ?? 0) > 0
  const hasFindUs = (entity.findUsAt?.length ?? 0) > 0

  const tabs: AnchorTab[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'visit', label: 'Visit' },
    ...(hasFindUs ? [{ id: 'find-us', label: 'Find Us At' }] : []),
    ...(hasDeals ? [{ id: 'deals', label: 'Deals' }] : []),
    ...(hasPortfolio ? [{ id: 'portfolio', label: 'Portfolio' }] : []),
    ...(hasCapabilities ? [{ id: 'capabilities', label: 'Capabilities' }] : []),
    ...(hasShop ? [{ id: 'shop', label: 'Shop' }] : []),
    ...(hasStory ? [{ id: 'about', label: 'About' }] : []),
    ...(hasPortfolio ? [{ id: 'gallery', label: 'Gallery' }] : []),
    { id: 'reviews', label: 'Reviews' },
  ]

  return (
    <>
      <SectionMark id="hero">
        <TemplateHero entity={entity} initialSaved={initialSaved} variant="creative" mode={mode} />
      </SectionMark>
      <EntityAnchorTabs tabs={tabs} />
      <SectionMark id="info-rail">
        <div id="overview" className="scroll-mt-32">
          <TemplateInfoRail entity={entity} />
        </div>
      </SectionMark>

      {/* At a Glance sits right under the quick facts on every template
          (ticket 140). Unconditional, as on Storefront, because it also
          carries the social row, which a page can have with no address,
          hours, phone or email. */}
      <SectionMark id="at-a-glance">
        <div id="visit" className="scroll-mt-32">
          <EntityAtAGlance
            entity={entity}
            mark={isFeatureEnabled('discoverRefresh') ? listingMark(entity) : undefined}
          />
        </div>
      </SectionMark>

      {/* Part D. On a sample page the store links lead nowhere real, so the
          buttons are inert there, as Deals is. */}
      <SectionMark id="order-on">
        <div inert={mode === 'example' || undefined} className="contents">
          <EntityOrderOn links={entity.orderLinks} businessName={entity.name} />
        </div>
      </SectionMark>
      <SectionMark id="find-us">
        <EntityFindUsAt stockists={entity.findUsAt} />
      </SectionMark>

      {/* Main's Deals section (part G, #328). On a sample page the wrapper is
          inert, so Copy code cannot record deal_code_copied for a listing that
          does not exist; live pages render it exactly as main does. */}
      <SectionMark id="deals">
        <div inert={mode === 'example' || undefined} className="contents">
          <EntityDeals listingId={entity.id} deals={entity.deals} now={new Date()} />
        </div>
      </SectionMark>

      <SectionMark id="locations">
        <EntityLocationsSection locations={entity.locations} />
      </SectionMark>

      {/* Main column + sticky trust aside. Booking, shop and team (ticket 184)
          sit in registry order and render bare with the column's kicker heading. */}
      <Reveal>
        <div className="bg-white">
          <div className="max-w-7xl mx-auto w-full px-5 md:px-8 lg:px-10 py-10 md:py-14 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-10">
            <div className="flex flex-col gap-12 md:gap-14 min-w-0">
              <SectionMark id="portfolio">
                {hasPortfolio && (
                  <section
                    id="portfolio"
                    aria-labelledby="portfolio-heading"
                    className="scroll-mt-32"
                  >
                    <TemplateSectionHeading
                      kicker="Selected Work"
                      heading="Portfolio"
                      headingId="portfolio-heading"
                    />
                    <PortfolioReel images={entity.images} />
                  </section>
                )}
              </SectionMark>

              <SectionMark id="capabilities">
                <TemplateCapabilities entity={entity} />
              </SectionMark>
              <SectionMark id="highlights">
                <EntityHighlightsSection
                  highlights={entity.highlights}
                  title="How a Commission Works"
                  bare
                />
              </SectionMark>
              <SectionMark id="booking">
                <EntityBookingSection
                  booking={entity.booking}
                  name={entity.name}
                  listingId={entity.id}
                  services={entity.details.services}
                  inertNote={mode === 'example' ? EXAMPLE_BOOKING_NOTE : undefined}
                  bare
                />
              </SectionMark>
              <SectionMark id="shop">
                <div id="shop" className="scroll-mt-32">
                  <EntityShopSection shop={entity.shop} bare />
                </div>
              </SectionMark>
              <SectionMark id="story">
                <TemplateStory entity={entity} imageSide="right" />
              </SectionMark>
              <SectionMark id="team">
                <EntityTeamSection team={entity.team} bare />
              </SectionMark>
              <SectionMark id="attributes">
                <EntityAttributes attributes={entity.attributes} bare />
              </SectionMark>
              <SectionMark id="links">
                <EntityLinks entity={entity} bare />
              </SectionMark>
            </div>

            <aside aria-label="Trust and verification">
              {/* One sticky wrapper for the panel and the credentials card: were
                  the panel sticky on its own it would slide over the card. */}
              <div className="lg:sticky lg:top-32">
                <TemplateTrustPanel entity={entity} />
                <SectionMark id="credentials">
                  <EntityCredentialsSection credentials={entity.credentials} bare />
                </SectionMark>
              </div>
            </aside>
          </div>
        </div>
      </Reveal>

      {/* Full gallery + lightbox — the reel is the curated feature, this is the complete work */}
      <SectionMark id="gallery">
        {hasGallery && (
          <div id="gallery" className="scroll-mt-32">
            <EntityMediaGallery entity={entity} images={entity.images} mode={mode} />
          </div>
        )}
      </SectionMark>

      <SectionMark id="video">
        <EntityVideoSection entity={entity} />
      </SectionMark>

      <SectionMark id="inquiry">
        <Reveal>
          <TemplateInquiryBand entity={entity} />
        </Reveal>
      </SectionMark>

      <SectionMark id="reviews">
        <Reveal>
          <div id="reviews" className="scroll-mt-32">
            <EntityReviewsSection
              entity={entity}
              userId={userId}
              isOwner={isOwner}
              hasReviewed={hasReviewed}
              ownReview={ownReview}
            />
          </div>
        </Reveal>
      </SectionMark>

      <SectionMark id="hiring">
        <EntityHiringBlock entity={entity} mode={mode} />
      </SectionMark>
      <SectionMark id="events">
        <EntityUpcomingEvents entity={entity} />
      </SectionMark>

      <SectionMark id="faq">
        <Reveal>
          <EntityFaqSection faqs={entity.faqs} />
        </Reveal>
      </SectionMark>
      <SectionMark id="activity">
        <EntityPlatformActivity entity={entity} />
      </SectionMark>
      <SectionMark id="related">
        <Reveal>
          <EntityRelatedDiscovery entity={entity} />
        </Reveal>
      </SectionMark>
    </>
  )
}
