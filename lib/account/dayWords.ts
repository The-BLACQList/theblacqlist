import type { PickReasonKind } from '@/lib/account/picks'
import type { PlannerPlace, Purpose, VisitKind } from '@/lib/account/dayPlanner'

// Ticket 414 round 4 (founder 12-20): each stop says what it's for under its
// time ("Lunch", "A Show") and why it's in the day ("You Saved This"). Both
// are worked out from what we know, never typed or stored. Word table:
// docs/blacqlist/tickets/414-plan-your-day.md, Round 4, Purpose words.

const BREAKFAST_UNTIL = 11 * 60 + 30
const LUNCH_FROM = BREAKFAST_UNTIL
const DINNER_FROM = 17 * 60
const NIGHT_FROM = 17 * 60

const SHOW = new Set([
  'Theater & Performing Arts',
  'Poetry & Spoken Word',
  'DJs & Live Music',
  'Musicians & Singers',
  'Dancers & Choreographers',
])
const CLASS = new Set([
  'Art Instruction & Workshops',
  'Art Classes & Workshops',
  'Cooking Classes',
  'Music Lessons',
  'Education & Tutoring',
  'Dance Studios',
  'Fitness Studios',
  'Yoga & Pilates',
  'Martial Arts & Boxing',
])
const SHOPPING = new Set(['Grocery & Markets', 'Retail & Gifts', 'Fashion & Apparel'])

/**
 * A title that marks a gathering to honour, pray or organise: always "An
 * Event", whatever the category says. A vigil listed under Musicians is not a
 * show.
 */
const GUARD =
  /\b(vigils?|memorials?|homegoings?|home ?going|funerals?|remembrance|commemorations?|prayers?|worship|services?|watch ?night|rall(y|ies)|town ?halls?)\b/i

/** What an event is for, from its listing's subcategory, that category's parent, and its title. */
export function eventPurpose(category: string | null | undefined, parent: string | null | undefined, title: string): Purpose {
  if (GUARD.test(title)) return 'An Event'
  const names = [category, parent].filter((n): n is string => !!n)
  if (names.some((n) => SHOW.has(n))) return 'A Show'
  if (names.some((n) => CLASS.has(n))) return 'A Class'
  if (names.some((n) => SHOPPING.has(n))) return 'Shopping'
  return 'An Event'
}

/** The planner's kind for an event's purpose: it sets the usual length and the evening tiers. */
export function eventKind(purpose: Purpose): VisitKind {
  switch (purpose) {
    case 'A Show':
      return 'show'
    case 'A Class':
      return 'class'
    case 'Shopping':
      return 'shop'
    default:
      return 'general'
  }
}

const ART = new Set(['Visual Art & Illustration'])
const FARM = new Set(['Farms & Farm Stands', 'Urban Farming & Community Gardens'])

/** What the stop is for, under its time: by the place's kind and the clock. An event's is set when it's read. */
export function purposeOf(p: Pick<PlannerPlace, 'kind' | 'category' | 'purpose'>, starts: number): Purpose {
  if (p.purpose) return p.purpose
  if (FARM.has(p.category ?? '')) return 'Shopping'
  switch (p.kind) {
    case 'coffee':
      return p.category === 'Bakeries & Pastry Shops' && starts < BREAKFAST_UNTIL ? 'Breakfast' : 'Coffee'
    case 'meal':
      return starts < LUNCH_FROM ? 'Breakfast' : starts < DINNER_FROM ? 'Lunch' : 'Dinner'
    case 'treat':
      return 'Something Sweet'
    case 'drinks':
      return 'Drinks'
    case 'shop':
      return 'Shopping'
    case 'show':
      return 'A Show'
    case 'class':
      return 'A Class'
    case 'care':
      return 'Self-Care'
    case 'culture':
      return ART.has(p.category ?? '') ? 'Art' : 'A Visit'
    default:
      return 'A Visit'
  }
}

/**
 * Why the stop is in the day, on the card under its name. Never miles: the
 * leg line has those. A save wins, then an event's day, then a hand add.
 */
export function whyOf(
  p: Pick<PlannerPlace, 'source' | 'event' | 'pickWhy'>,
  opts: { starts: number; added?: boolean }
): string {
  if (p.source === 'saved') return 'You Saved This'
  if (p.event) return opts.starts >= NIGHT_FROM ? 'On That Night' : 'On That Day'
  if (opts.added) return 'You Added This'
  if (p.source === 'pick') return p.pickWhy ? `Picked for You · ${p.pickWhy}` : 'Picked for You'
  return p.pickWhy ?? 'Near Your Start'
}

/** A pick's reason as the why line says it: "Like a Place You Saved", "Because You Chose Art". */
export function pickWhy(kind: PickReasonKind, reason: string): string | null {
  switch (kind) {
    case 'saved':
      return 'Like a Place You Saved'
    case 'viewed':
      return 'Like a Place You Looked At'
    case 'interest': {
      const subject = reason.replace(/^You Like\s+/, '').trim()
      return subject ? `Because You Chose ${subject}` : null
    }
    case 'new':
    case 'popular':
    case 'featured':
      return reason.trim() || null
  }
}

// ─── Round 5 (founder 12-21): In Person and the address ──────────────────────

/** A saved place with no street address on its listing page. */
export const NO_ADDRESS = 'No Public Address · See Their Page'

/**
 * Where a stop is, under its name (W1 A): the street the listing page shows,
 * led by "In Person" for a shopping stop ("In Person · 204 Market Lane").
 * No street: "No Public Address · See Their Page" (only saved or asked-for
 * places get here; the engine never picks one on its own).
 */
export function whereOf(p: Pick<PlannerPlace, 'street'>, purpose: Purpose): { lead: 'In Person' | null; text: string; address: boolean } {
  const street = p.street?.trim()
  if (!street) return { lead: null, text: NO_ADDRESS, address: false }
  return { lead: purpose === 'Shopping' ? 'In Person' : null, text: street, address: true }
}

// Ticket 503 (founder 12-30): what leaves the site (the calendar file, the
// Google Maps route, the reminder email) carries a place's name and city,
// never its street, zip or map pin. The planner's own screen still shows the
// street the listing page shows (`whereOf`).

/**
 * The city for a stop someone can go to: "Atlanta, GA". Null when the listing
 * shows no public street (there is nowhere to send people) or has no city.
 */
export function cityOf(p: Pick<PlannerPlace, 'street' | 'city' | 'state'>): string | null {
  const city = p.city?.trim()
  if (!p.street?.trim() || !city) return null
  return [city, p.state?.trim()].filter(Boolean).join(', ')
}

/**
 * The place and its city: "Kiln Café, Atlanta, GA". An event is named by its
 * venue ("Kiln Hall, Atlanta, GA"), which is what Maps can find. Null when
 * `cityOf` is.
 */
export function nameAndCity(p: Pick<PlannerPlace, 'name' | 'area' | 'event' | 'street' | 'city' | 'state'>): string | null {
  const city = cityOf(p)
  if (!city) return null
  const name = (p.event && p.area?.trim()) || p.name.trim()
  return `${name}, ${city}`
}

/**
 * The one kind line under the address (round 5 tidy): only where it adds to
 * the purpose. Shopping, Something Sweet and Self-Care say what kind of place
 * ("Clothing Boutique"); an event says where it is (its venue).
 */
export function kindLine(p: Pick<PlannerPlace, 'area' | 'category' | 'event'>, purpose: Purpose): string | null {
  if (p.event) return p.area?.trim() || null
  if (purpose === 'Shopping' || purpose === 'Something Sweet' || purpose === 'Self-Care') return p.category?.trim() || p.area?.trim() || null
  return null
}

/** The why line on a stop. "Near Your Start" is said once, on the Starting From card, so a stop shows none. */
export function stopWhy(p: Pick<PlannerPlace, 'source' | 'event' | 'pickWhy'>, opts: { starts: number; added?: boolean }): string | null {
  const why = whyOf(p, opts)
  return why === 'Near Your Start' ? null : why
}
