'use server'

import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { checkRateLimit } from '@/lib/security/rate-limit'
import { isFeatureEnabled } from '@/lib/env'
import { recordSource } from '@/lib/analytics/recordSource'
import { trackServerEvent } from '@/lib/analytics/server'
import { checkDescription } from '@/lib/stripe/planChecks'
import { geocodeAddress } from '@/lib/listings/geocode'
import { mapEventVenue } from '@/lib/listings/eventGeocode'
import { parseWeeklyHours } from '@/lib/listings/hours'
import type { WeeklyHours } from '@/types'
import type { Json } from '@/lib/supabase/types'
import { firstSentence, foldFounderStory } from '@/lib/listings/draftSeed'
import { CREATOR_PARENT_SLUG } from '@/lib/listings/creatorCategories'
import { isSubcategory, pickInsideGroupMessage } from '@/lib/categories/leaf'
import { levelsForCategory, validateLevels } from '@/lib/listings/levels'
import { loadCategoryLevels } from '@/lib/listings/levelRows'
import { canAccess } from '@/lib/stripe/features'
import { eventQuotaFor, EVENTS_NEED_GROWTH_MESSAGE } from '@/lib/stripe/jobPostings'
import { eventCityFor } from '@/lib/events/eventCity'
import { submittedZone, wallTimeToIso } from '@/lib/events/eventZone'
import { createJobDraft, generateSlug } from '@/lib/services/listings/createJobDraft'
import {
  VALID_ENTITY_TYPES,
  VALID_LOCATION_TYPES,
  VALID_CTA_TYPES,
  SELF_SERVE_OWNERSHIP_LABELS,
  JOB_EMPLOYMENT_TYPES,
  JOB_WORKPLACE_TYPES,
  JOB_SALARY_PERIODS,
} from '@/lib/constants/listing'
import { assertCanPost } from '@/lib/account/standing'
import { withWebsiteScheme } from '@/lib/listings/websiteUrl'
import { readEventTickets } from '@/lib/events/tickets'

type FieldErrors = Partial<Record<string, string>>

export type CreateListingState =
  | { error: string; fieldErrors?: FieldErrors }
  | {
      success: true
      listingId: string
      listingName: string
      slug: string
      /** Set when the draft saved but the "suggest a category" request did not. */
      warning?: string
    }
  | null

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ZIP_RE = /^\d{5}(-\d{4})?$/
// A bare host name, as step 0 sends it: "example.com", "shop.example.co.uk".
const HOST_RE = /^(?=.{1,253}$)[a-z0-9-]+(\.[a-z0-9-]+)+$/i

function isValidUrl(url: string): boolean {
  return url.startsWith('https://') || url.startsWith('http://')
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

// One account adding many listings in an hour looks like a script, not a
// business owner. Shared with the other listing action through the same
// bucket, so switching actions does not reset the count.
// Windows stay at an hour or less: prune_rate_limit_counters() deletes any
// counter whose window started over an hour ago, so a longer window would
// quietly reset partway through.
const RATE_LIMIT = 10
const RATE_WINDOW_SECONDS = 60 * 60

export async function createListingAction(
  _prev: CreateListingState,
  formData: FormData
): Promise<CreateListingState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'You must be signed in to submit a listing.' }
  }

  const cantPost = await assertCanPost(user.id)
  if (cantPost) return { error: cantPost }

  if (
    !(await checkRateLimit({
      bucket: 'listing_submit',
      identifier: user.id,
      limit: RATE_LIMIT,
      windowSeconds: RATE_WINDOW_SECONDS,
    }))
  ) {
    return { error: 'You have added a lot of listings in the last hour. Please try again later.' }
  }

  const entityType = formData.get('entity_type')?.toString().trim() ?? ''

  // Scoped to event/job on purpose. Server Action IDs are stable and callable
  // without the page that renders the form, so 404'ing /add-event and /add-job
  // closes the door but leaves the window open. This closes the window — and
  // ONLY for the two entity types behind the flag, because the shipped
  // /add-business quick start calls this same action (QuickStart.tsx) and must
  // keep working.
  if (
    (entityType === 'event' || entityType === 'job') &&
    !isFeatureEnabled('postingSubmissions')
  ) {
    return { error: 'Event and job submissions are not open yet.' }
  }

  // Jobs has its own switch on top (ticket 282). Events don't.
  if (entityType === 'job' && !isFeatureEnabled('jobsOpen')) {
    return { error: 'Job submissions are not open yet.' }
  }

  // Creators come through the business path with three differences (ticket
  // 132): an "I'm 18 or older" attestation is required, the category must be a
  // Creators subcategory, and the page is always listed as online ('virtual').
  // A city, when given, only places the page in that city's listings and URL.
  const isCreator = entityType === 'creator'
  const isBusinessPath = entityType !== 'event' && entityType !== 'job'

  const name = formData.get('name')?.toString().trim() ?? ''
  const categoryId = formData.get('category_id')?.toString().trim() ?? ''
  const rawDescription = formData.get('description')?.toString().trim() ?? ''
  // Business path (ticket 126): the founder story joins the about text instead
  // of being dropped, and an empty one line is seeded from the first sentence.
  const description = isBusinessPath
    ? foldFounderStory(rawDescription, formData.get('founder_story')?.toString() ?? null)
    : rawDescription
  const taglineRaw = formData.get('tagline')?.toString().trim() ?? ''
  const tagline = isBusinessPath && !taglineRaw ? firstSentence(rawDescription) : taglineRaw
  const locationType = formData.get('location_type')?.toString().trim() ?? ''
  const cityIdRaw = formData.get('city_id')?.toString().trim() || null
  const categoryRequestWords = formData.get('category_request_words')?.toString().trim() || null
  const categoryRequestName = formData.get('category_request_name')?.toString().trim() || null
  let cityText = formData.get('city_text')?.toString().trim() || null
  const stateText = formData.get('state_text')?.toString().trim() || null
  const serviceAreaDescription = formData.get('service_area_description')?.toString().trim() || null
  const shipsNationwide = formData.get('ships_nationwide') === 'true'
  const websiteUrl = withWebsiteScheme(formData.get('website_url')?.toString().trim() || null)
  const email = formData.get('email')?.toString().trim() || null
  const phone = formData.get('phone')?.toString().trim() || null
  const addressLine1 = formData.get('address_line_1')?.toString().trim() || null
  const zip = formData.get('zip')?.toString().trim() || null
  const hoursRaw = formData.get('hours')?.toString().trim() || null
  // Set by step 0 when the owner used the site import (ticket 127). Only the
  // host is kept, so the team can see where a page's first draft came from.
  const importedFromRaw = formData.get('imported_from')?.toString().trim().toLowerCase() || null
  const importedFrom = importedFromRaw && HOST_RE.test(importedFromRaw) ? importedFromRaw : null
  const ctaType = formData.get('cta_type')?.toString().trim() ?? ''
  const ctaUrl = formData.get('cta_url')?.toString().trim() || null
  const socialInstagram = formData.get('social_instagram')?.toString().trim() || null
  const socialFacebook = formData.get('social_facebook')?.toString().trim() || null
  const socialTwitter = formData.get('social_twitter')?.toString().trim() || null
  const socialTiktok = formData.get('social_tiktok')?.toString().trim() || null
  const socialLinkedin = formData.get('social_linkedin')?.toString().trim() || null
  const socialYoutube = formData.get('social_youtube')?.toString().trim() || null
  const logoPath = formData.get('logo_path')?.toString().trim() || null
  const coverImagePath = formData.get('cover_image_path')?.toString().trim() || null
  const tempEntityId = formData.get('temp_entity_id')?.toString().trim() || null
  const ownershipAttested = formData.get('ownership_attested') === 'true'
  // Creators only. There is no column for it: a creator page cannot be created
  // without it, so ownership_attested_at on a creator page is also the moment
  // the person attested they are 18 or older.
  const ageAttested = formData.get('age_attested') === 'true'
  // Lets a creator button reuse a CTA type with a person-worded label
  // ("Follow me" on subscribe). Same limit as the CTA editor (updateCta.ts).
  const ctaLabelOverride = formData.get('cta_label_override')?.toString().trim() || null
  // Ownership label is authoritative and required. Default to 'black_owned' only
  // if the field is entirely absent (older clients); an explicit invalid value is
  // rejected below.
  const ownershipLabelRaw = formData.get('ownership_label')
  const ownershipLabel =
    ownershipLabelRaw === null ? 'black_owned' : ownershipLabelRaw.toString().trim()

  // Event-only fields (read regardless; used only when entityType === 'event').
  const isEvent = entityType === 'event'
  const startsAtRaw = formData.get('starts_at')?.toString().trim() || ''
  const endsAtRaw = formData.get('ends_at')?.toString().trim() || ''
  const isOnline = formData.get('is_online') === 'true'
  const venueName = formData.get('venue_name')?.toString().trim() || null
  const venueAddress = formData.get('venue_address')?.toString().trim() || null
  const tickets = readEventTickets(formData)
  // Set when the owner starts the event from a page's Events tab (ticket 106).
  const organizerRaw = formData.get('organizer_listing_id')?.toString().trim() || ''

  // Job-only fields (read regardless; used only when entityType === 'job').
  const isJob = entityType === 'job'
  const employmentType = formData.get('employment_type')?.toString().trim() ?? ''
  const workplaceType = formData.get('workplace_type')?.toString().trim() ?? ''
  const salaryMinRaw = formData.get('salary_min')?.toString().trim() || ''
  const salaryMaxRaw = formData.get('salary_max')?.toString().trim() || ''
  const salaryPeriod = formData.get('salary_period')?.toString().trim() || ''
  const applyUrl = formData.get('apply_url')?.toString().trim() || null
  const applyEmail = formData.get('apply_email')?.toString().trim() || null
  const closesAtRaw = formData.get('closes_at')?.toString().trim() || ''

  const fieldErrors: FieldErrors = {}
  let hours: WeeklyHours | null = null

  if (!VALID_ENTITY_TYPES.includes(entityType as (typeof VALID_ENTITY_TYPES)[number])) {
    fieldErrors.entity_type = 'Select a listing type.'
  }

  // Black Institution is not a choice here: only The BLACQList gives it (508).
  if (!(SELF_SERVE_OWNERSHIP_LABELS as readonly string[]).includes(ownershipLabel)) {
    fieldErrors.ownership_label = isCreator
      ? 'Confirm how you are listed.'
      : 'Select whether your business is Black-Owned or an Ally.'
  }

  if (isCreator) {
    if (!ownershipAttested) {
      fieldErrors.ownership_attested = 'Confirm this page is about you.'
    }
    if (!ageAttested) {
      fieldErrors.age_attested = 'You must be 18 or older to add a creator page.'
    }
  }

  if (name.length < 2) {
    fieldErrors.name = 'Name must be at least 2 characters.'
  } else if (name.length > 120) {
    fieldErrors.name = 'Name must be 120 characters or fewer.'
  }

  // A business one line is seeded from the description when left empty, so
  // only a typed one that is too short is an error there.
  const taglineMin = isBusinessPath ? 5 : 10
  if (tagline.length < taglineMin) {
    fieldErrors.tagline = `Short description must be at least ${taglineMin} characters.`
  } else if (tagline.length > 120) {
    fieldErrors.tagline = 'Short description must be 120 characters or fewer.'
  }

  if (!categoryId) {
    fieldErrors.category_id = 'Select a category.'
  }

  // "What do you do?" asks for one to three sentences, so a business can be short.
  const descriptionMin = isBusinessPath ? 15 : 20
  if (description.length < descriptionMin) {
    fieldErrors.description = `Description must be at least ${descriptionMin} characters.`
  } else if (description.length > 2000) {
    fieldErrors.description = 'Description must be 2000 characters or fewer.'
  }

  // Events derive their location_type from the online toggle, and jobs from the
  // workplace type — a remote role is 'virtual', hybrid is 'hybrid', on-site is
  // 'physical'. Everything else submits an explicit location_type.
  const effectiveLocationType = isEvent
    ? isOnline
      ? 'virtual'
      : 'physical'
    : isJob
      ? workplaceType === 'remote'
        ? 'virtual'
        : workplaceType === 'hybrid'
          ? 'hybrid'
          : 'physical'
      : isCreator
        ? 'virtual'
        : locationType
  if (
    !VALID_LOCATION_TYPES.includes(effectiveLocationType as (typeof VALID_LOCATION_TYPES)[number])
  ) {
    fieldErrors.location_type = 'Select where you operate.'
  }

  // Parsed event timestamps (only meaningful when isEvent).
  let startsAtIso: string | null = null
  let endsAtIso: string | null = null
  // Ticket 454: the times are on the clock where the event is held.
  const eventTimezone = submittedZone(formData.get('timezone'), stateText)

  if (isEvent) {
    startsAtIso = wallTimeToIso(startsAtRaw ?? '', eventTimezone)
    if (!startsAtIso) fieldErrors.starts_at = 'Enter a valid start date and time.'
    if (endsAtRaw) {
      endsAtIso = wallTimeToIso(endsAtRaw, eventTimezone)
      if (!endsAtIso) {
        fieldErrors.ends_at = 'Enter a valid end date and time.'
      } else if (startsAtIso && endsAtIso < startsAtIso) {
        fieldErrors.ends_at = 'End must be after the start.'
      }
    }
    if (!tickets.ok) fieldErrors[tickets.field] = tickets.error
    if (!isOnline && !venueName) {
      fieldErrors.venue_name = 'Add a venue name, or mark the event online.'
    }
  } else if (isJob) {
    if (!JOB_EMPLOYMENT_TYPES.includes(employmentType as (typeof JOB_EMPLOYMENT_TYPES)[number])) {
      fieldErrors.employment_type = 'Select an employment type.'
    }
    if (!JOB_WORKPLACE_TYPES.includes(workplaceType as (typeof JOB_WORKPLACE_TYPES)[number])) {
      fieldErrors.workplace_type = 'Select where the work happens.'
    }

    // Salary is optional, but the DB CHECKs require a period whenever either
    // bound is set, and max >= min. Mirror both here so the failure is a field
    // message rather than a raw constraint violation.
    if (salaryMinRaw && (isNaN(Number(salaryMinRaw)) || Number(salaryMinRaw) < 0)) {
      fieldErrors.salary_min = 'Enter a number, or leave pay blank.'
    }
    if (salaryMaxRaw && (isNaN(Number(salaryMaxRaw)) || Number(salaryMaxRaw) < 0)) {
      fieldErrors.salary_max = 'Enter a number, or leave pay blank.'
    }
    if (
      salaryMinRaw &&
      salaryMaxRaw &&
      !fieldErrors.salary_min &&
      !fieldErrors.salary_max &&
      Number(salaryMaxRaw) < Number(salaryMinRaw)
    ) {
      fieldErrors.salary_max = 'Maximum pay must be at least the minimum.'
    }
    if ((salaryMinRaw || salaryMaxRaw) && !salaryPeriod) {
      fieldErrors.salary_period = 'Choose a pay period (per hour, per year, …).'
    }
    if (
      salaryPeriod &&
      !JOB_SALARY_PERIODS.includes(salaryPeriod as (typeof JOB_SALARY_PERIODS)[number])
    ) {
      fieldErrors.salary_period = 'Choose a valid pay period.'
    }

    // A posting nobody can respond to is not a posting.
    if (!applyUrl && !applyEmail) {
      fieldErrors.apply_url = 'Add an application link or an email to apply to.'
    }
    if (applyUrl && !isValidUrl(applyUrl)) {
      fieldErrors.apply_url = 'Application link must start with https://'
    }
    if (applyEmail && !isValidEmail(applyEmail)) {
      fieldErrors.apply_email = 'Enter a valid email address.'
    }

    if (closesAtRaw) {
      const closes = new Date(closesAtRaw)
      if (isNaN(closes.getTime())) {
        fieldErrors.closes_at = 'Enter a valid closing date.'
      } else if (closes.getTime() < Date.now()) {
        fieldErrors.closes_at = 'The closing date must be in the future.'
      }
    }
  } else {
    if (!VALID_CTA_TYPES.includes(ctaType as (typeof VALID_CTA_TYPES)[number])) {
      fieldErrors.cta_type = 'Select a primary call to action.'
    }
    if (ctaLabelOverride && ctaLabelOverride.length > 50) {
      fieldErrors.cta_type = 'Button text must be 50 characters or fewer.'
    }
    if (websiteUrl && !isValidUrl(websiteUrl)) {
      fieldErrors.website_url = 'Website must start with https://'
    }
    if (email && !isValidEmail(email)) {
      fieldErrors.email = 'Enter a valid email address.'
    }
    // cta_url holds different value kinds depending on the action: an email for
    // "email" (and "message" from an older client), a phone for "call", a web
    // link otherwise. Validate accordingly.
    if (ctaUrl) {
      if (ctaType === 'email' || ctaType === 'message') {
        if (!isValidEmail(ctaUrl)) fieldErrors.cta_url = 'Enter a valid email address.'
      } else if (ctaType === 'call') {
        // phone number — accept as entered (rendered as a tel: link)
      } else if (!isValidUrl(ctaUrl)) {
        fieldErrors.cta_url = 'URL must start with https://'
      }
    }

    const socialFields: [string, string | null][] = [
      ['social_instagram', socialInstagram],
      ['social_facebook', socialFacebook],
      ['social_twitter', socialTwitter],
      ['social_tiktok', socialTiktok],
      ['social_linkedin', socialLinkedin],
      ['social_youtube', socialYoutube],
    ]
    for (const [key, val] of socialFields) {
      if (val && !isValidUrl(val)) {
        fieldErrors[key] = 'Must be a valid URL starting with https://'
      }
    }

    // Plan limits (ticket 119). Every new listing starts on Free. Jobs and
    // events write their own details tables and are not covered here.
    if (!fieldErrors.description) {
      const descriptionError = checkDescription('free', description, null)
      // When only the folded-in founder story pushes it over, say so on the
      // story box, not on an about box that is within the limit by itself.
      if (descriptionError) {
        if (description !== rawDescription && !checkDescription('free', rawDescription, null)) {
          fieldErrors.founder_story = `${descriptionError} Your story is added to it, so shorten one of them.`
        } else {
          fieldErrors.description = descriptionError
        }
      }
    }
    // Social links are saved on Free (the site import finds them, ticket 127)
    // and stay off the public page until Starter: see socialLinksShowOnPage.

    if (addressLine1 && addressLine1.length > 200) {
      fieldErrors.address_line_1 = 'Street address must be 200 characters or fewer.'
    }
    if (zip && !ZIP_RE.test(zip)) {
      fieldErrors.zip = 'Enter a 5-digit ZIP code.'
    }
    if (hoursRaw) {
      try {
        hours = parseWeeklyHours(JSON.parse(hoursRaw))
      } catch {
        hours = null
      }
      if (!hours) fieldErrors.hours = 'Check the times for each open day, then save again.'
    }

    // "Suggest a new category": the listing is saved under the closest group
    // (category_id) and the request goes to the team. Limits match the table.
    if (categoryRequestName !== null) {
      if (categoryRequestName.length < 2 || categoryRequestName.length > 60) {
        fieldErrors.category_request_name = 'Category name must be 2 to 60 characters.'
      }
      if (categoryRequestWords && categoryRequestWords.length > 500) {
        fieldErrors.category_request_words = 'Keep this to 500 characters or fewer.'
      }
    }
    if (cityIdRaw && !UUID_RE.test(cityIdRaw)) {
      fieldErrors.city_id = 'Pick your city from the list.'
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { error: 'Please fix the errors below.', fieldErrors }
  }

  const useId = tempEntityId && /^[0-9a-f-]{36}$/.test(tempEntityId) ? tempEntityId : undefined

  // Events, ticket 106. Two checks before anything is written.
  //
  // The plan gate. Below Growth an event can never be published, so a draft
  // would only be a dead end; say so now, with the upgrade line. At the cap a
  // draft is still fine: the owner can unpublish another event and submit this
  // one, and submitListingForReview checks the count then. Behind paidPostings
  // like the submit check, so the two gates switch on together.
  //
  // The host page. Only a business-shaped page this owner controls can host
  // the event; anything else is refused rather than silently dropped, because
  // the owner asked for this page by name.
  let organizerId: string | null = null
  if (isEvent) {
    if (isFeatureEnabled('paidPostings')) {
      const quotaRead = await eventQuotaFor(supabase, user.id)
      if (!quotaRead.ok) {
        return { error: 'Could not check your event allowance right now. Please try again.' }
      }
      if (!canAccess(quotaRead.value.tier, 'events')) {
        return { error: EVENTS_NEED_GROWTH_MESSAGE }
      }
    }
    if (organizerRaw) {
      const { data: org } = UUID_RE.test(organizerRaw)
        ? await supabase
            .from('listings')
            .select('id, entity_type')
            .eq('id', organizerRaw)
            .eq('owner_user_id', user.id)
            .is('deleted_at', null)
            .maybeSingle()
        : { data: null }
      if (!org || org.entity_type === 'event' || org.entity_type === 'job') {
        return { error: 'That page could not host this event. Start it again from your page.' }
      }
      organizerId = org.id
    }
  }

  // No embedded parent here. A hinted embed from categories to itself
  // (categories!categories_parent_id_fkey) fails in PostgREST with PGRST200,
  // and reading that error as "not found" refused every new page from
  // 2026-10-08 to 2026-10-11. Two plain lookups can't break that way.
  const { data: category, error: categoryError } = await supabase
    .from('categories')
    .select('id, name, slug, parent_id')
    .eq('id', categoryId)
    .eq('is_active', true)
    .maybeSingle()

  if (categoryError) {
    console.error('[createListing] category lookup error:', categoryError)
    return { error: 'Something went wrong creating your listing. Please try again.' }
  }

  if (!category) {
    return {
      error: 'Please fix the errors below.',
      fieldErrors: { category_id: 'Invalid category. Please select again.' },
    }
  }

  // The owner's "main role" pick. A pick the category doesn't allow (or none,
  // when the question was skipped) falls back to the category's default
  // rather than failing: the level is never worth losing a new page over.
  // No level columns yet (null map) means no primary_level on the insert;
  // once the migration runs, the insert trigger fills it from the category.
  const levelMap = await loadCategoryLevels(supabase, [category.id])
  const catLevels = levelMap ? (levelMap.get(category.id) ?? levelsForCategory(null)) : null
  const levelPick = catLevels
    ? validateLevels(formData.get('primary_level')?.toString() ?? '', [], catLevels.allowed_levels)
    : null
  const primaryLevel = catLevels ? (levelPick?.ok ? levelPick.primary : catLevels.default_level) : null

  let parentSlug: string | null = null
  if (category.parent_id) {
    const { data: parent, error: parentError } = await supabase
      .from('categories')
      .select('slug')
      .eq('id', category.parent_id)
      .maybeSingle()
    if (parentError) {
      console.error('[createListing] parent category lookup error:', parentError)
      return { error: 'Something went wrong creating your listing. Please try again.' }
    }
    parentSlug = parent?.slug ?? null
  }

  // Creators & Influencers is the creator path's alone (lib/listings/creatorCategories.ts).
  if (
    !isCreator &&
    (category.slug === CREATOR_PARENT_SLUG || parentSlug === CREATOR_PARENT_SLUG)
  ) {
    return {
      error: 'Please fix the errors below.',
      fieldErrors: { category_id: 'Creator pages have their own sign-up. Please pick another category.' },
    }
  }
  if (isCreator && parentSlug !== CREATOR_PARENT_SLUG) {
    return {
      error: 'Please fix the errors below.',
      fieldErrors: { category_id: 'Pick what you make most.' },
    }
  }

  // Ticket 314: a page is filed on a subcategory, never on a top-level group.
  // The one exception is a page whose owner suggested a new category: it waits
  // under the closest group (which must be a group) until the team decides in
  // /admin/category-requests. Jobs keep "All {Group}".
  if (!isJob) {
    const suggesting = isBusinessPath && categoryRequestName !== null
    if (suggesting && category.parent_id !== null) {
      return {
        error: 'Please fix the errors below.',
        fieldErrors: { category_id: 'Pick the closest group for your new category.' },
      }
    }
    if (!suggesting && !isSubcategory(category)) {
      return {
        error: 'Please fix the errors below.',
        fieldErrors: { category_id: pickInsideGroupMessage(category.name) },
      }
    }
  }

  // Jobs share their write path with the four step flow (ticket 152). Everything
  // above has validated; the service does the slug, the insert and the details.
  if (isJob) {
    const created = await createJobDraft(supabase as unknown as SupabaseClient, {
      userId: user.id,
      reuseId: useId,
      fields: {
        name,
        tagline,
        categoryId,
        cityId: null,
        primaryLevel,
        ownershipLabel,
        ownershipAttested,
        hiringListingId: null,
        description,
        employmentType,
        workplaceType,
        salaryMin: salaryMinRaw ? Number(salaryMinRaw) : null,
        salaryMax: salaryMaxRaw ? Number(salaryMaxRaw) : null,
        salaryPeriod: salaryPeriod || null,
        applyUrl,
        applyEmail,
        closesAt: closesAtRaw ? new Date(closesAtRaw).toISOString() : null,
      },
    })
    if (!created.ok) return { error: created.error }
    return { success: true, listingId: created.listingId, listingName: name, slug: created.slug }
  }

  // City (ticket 126). Until now no listing got a city_id, so every page URL
  // fell back to /online/. Prefer the picked id; otherwise match the typed city
  // name to an active city. An unknown city stays as text only.
  let cityId: string | null = null
  if (isBusinessPath && (effectiveLocationType !== 'virtual' || isCreator)) {
    const cityQuery = supabase.from('cities').select('id, name').eq('is_active', true)
    const { data: cities } = cityIdRaw
      ? await cityQuery.eq('id', cityIdRaw).limit(1)
      : cityText
        ? await cityQuery.ilike('name', cityText.replace(/[%_\\]/g, '\\$&')).limit(2)
        : { data: null }
    // Two active cities with the same name (Columbus GA and OH) is ambiguous by
    // name alone; leave it for the owner to pick on the finish page.
    const onlyCity = cities && cities.length === 1 ? cities[0] : undefined
    if (onlyCity) {
      cityId = onlyCity.id
      cityText = cityText ?? onlyCity.name
    } else if (cityIdRaw) {
      return {
        error: 'Please fix the errors below.',
        fieldErrors: { city_id: 'That city is not on our list yet. Pick another or type it in.' },
      }
    }
  }

  // A street address gets a map pin, as on the dashboard. A null result only
  // means no pin (lib/listings/geocode.ts), never a failed save.
  const hasStreetAddress =
    isBusinessPath && effectiveLocationType !== 'virtual' && addressLine1 !== null
  const geo = hasStreetAddress
    ? await geocodeAddress({ address: addressLine1, city: cityText, state: stateText, zip })
    : null

  let slug = generateSlug(name)
  if (!slug) slug = `listing-${Date.now().toString(36)}`

  const { data: existingSlug } = await supabase
    .from('listings')
    .select('id')
    .eq('slug', slug)
    .maybeSingle()

  if (existingSlug) {
    slug = `${slug}-${Date.now().toString(36)}`
  }


  const { data: listing, error: listingError } = await supabase
    .from('listings')
    .insert({
      ...(useId ? { id: useId } : {}),
      name,
      entity_type: entityType,
      category_id: categoryId,
      ...(cityId ? { city_id: cityId } : {}),
      location_type: effectiveLocationType,
      status: 'draft',
      source: 'owner',
      submitted_by: user.id,
      owner_user_id: user.id,
      tagline: tagline || null,
      slug,
      tier: 'free',
      trust_tier: 'unclaimed',
      ships_nationwide: shipsNationwide,
      service_area_description: serviceAreaDescription,
      logo_path: logoPath,
      cover_image_path: coverImagePath,
      ownership_label: ownershipLabel,
      ownership_attested: ownershipAttested,
      ownership_attested_at: ownershipAttested ? new Date().toISOString() : null,
      ...(primaryLevel ? { primary_level: primaryLevel } : {}),
    })
    .select('id')
    .single()

  if (listingError || !listing) {
    console.error('[createListing] listings insert error:', listingError)
    return { error: 'Something went wrong creating your listing. Please try again.' }
  }

  // Jobs return earlier through createJobDraft (ticket 152).
  const detailsError = isEvent
    ? (
        await (supabase as unknown as SupabaseClient).from('listing_details_event').insert({
          listing_id: listing.id,
          description,
          starts_at: startsAtIso!,
          ends_at: endsAtIso,
          timezone: eventTimezone,
          is_online: isOnline,
          venue_name: venueName,
          venue_address: venueAddress,
          city_text: cityText,
          state: stateText,
          // Checked above: a refused field returned before this point.
          ...(tickets.ok ? { ...tickets.value, cta_url: tickets.value.ticket_url } : {}),
          organizer_listing_id: organizerId,
        })
      ).error
    : (
        await supabase.from('listing_details_business').insert({
          listing_id: listing.id,
          description,
          cta_type: ctaType,
          cta_url: ctaUrl,
          cta_label_override: ctaLabelOverride,
          email,
          phone,
          website_url: websiteUrl,
          city_text: cityText,
          state: stateText,
          ...(hasStreetAddress
            ? { address_line_1: addressLine1, zip, lat: geo?.lat ?? null, lng: geo?.lng ?? null }
            : {}),
          // WeeklyHours is plain JSON; the generated insert type only knows Json.
          ...(hours ? { hours: hours as unknown as Json } : {}),
          ships_nationwide: shipsNationwide,
          social_instagram: socialInstagram,
          social_facebook: socialFacebook,
          social_twitter: socialTwitter,
          social_tiktok: socialTiktok,
          social_linkedin: socialLinkedin,
          social_youtube: socialYoutube,
        })
      ).error

  if (detailsError) {
    await supabase.from('listings').delete().eq('id', listing.id)
    return {
      error: isEvent
        ? 'Failed to save your event details. Please try again.'
        : isCreator
          ? 'Failed to save your page details. Please try again.'
          : 'Failed to save your business details. Please try again.',
    }
  }

  // Ticket 414: the venue's map point, for Plan Your Day. Ticket 457: the city
  // it is found by, there and in This Week. Both best effort: the draft stands,
  // and saving the event's details tries again.
  if (isEvent) {
    const sb = supabase as unknown as SupabaseClient
    const venue = { isOnline, venueAddress, cityText, state: stateText }
    const point = await mapEventVenue(sb, listing.id, venue)
    const city = await eventCityFor(sb, venue, point ?? null)
    if (city) {
      const { error: cityError } = await supabase.from('listings').update({ city_id: city.id }).eq('id', listing.id)
      if (cityError) {
        console.error(
          JSON.stringify({ level: 'error', op: 'create_event_city', listingId: listing.id, code: cityError.code })
        )
      } else {
        cityId = city.id
      }
    }
  }

  // Owners cannot write admin_notes (listings_owner_guard), so this note goes
  // through the service client. It is a hint for the review queue only: a
  // failure is logged and the draft stands.
  if (isBusinessPath && importedFrom) {
    const { error: noteError } = await createServiceClient()
      .from('listings')
      .update({ admin_notes: `Imported from ${importedFrom}` })
      .eq('id', listing.id)
      .eq('owner_user_id', user.id)
    if (noteError) {
      console.error(
        JSON.stringify({ level: 'error', op: 'create_listing_import_note', listingId: listing.id, code: noteError.code })
      )
    }
  }

  // The draft is already saved, so a failed request is reported, not undone.
  let warning: string | undefined
  if (isBusinessPath && categoryRequestName) {
    const { error: requestError } = await supabase.from('category_requests').insert({
      listing_id: listing.id,
      requested_by: user.id,
      owner_words: (categoryRequestWords || rawDescription).slice(0, 500),
      proposed_name: categoryRequestName,
      parent_category_id: categoryId,
    })
    if (requestError) {
      console.error(
        JSON.stringify({ level: 'error', op: 'create_listing_category_request', listingId: listing.id, code: requestError.code })
      )
      warning =
        'Your draft is saved, but your new category suggestion did not go through. You can suggest it again from your page.'
    }
  }

  // Where the owner first came from (ticket 485, best effort). Events aren't
  // new pages for this count.
  if (isBusinessPath) await recordSource(createServiceClient(), { listing_id: listing.id })

  trackServerEvent({
    event_name: 'listing_draft_created',
    entity_id: listing.id,
    entity_type: 'listing',
    user_id: user.id,
    properties: {
      entity_type: entityType,
      category_id: categoryId,
      source: 'web_form',
      has_city: cityId !== null,
      site_import: Boolean(importedFrom),
      category_requested: Boolean(categoryRequestName) && !warning,
    },
  })

  return { success: true, listingId: listing.id, listingName: name, slug, ...(warning ? { warning } : {}) }
}
