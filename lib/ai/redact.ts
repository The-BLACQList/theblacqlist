/**
 * Street addresses and the owner's own name, taken out of owner text before it
 * reaches a prompt.
 *
 * The Privacy Policy says: "We don't send your phone number, email, street
 * address or your own name to the AI." Phone and email are handled by
 * `redactContactPatterns` in sanitize.ts. This module is the other half, and
 * `sanitizeForPrompt` runs it on every field. It is plain functions with no
 * server imports so any later prompt path (ticket 128, AI drafts in
 * /add-business) can reuse it as is.
 *
 * ── Addresses: tuned against false positives, unlike the contact patterns ────
 * A phone pattern can be loose because ten digits in a row are almost never
 * ordinary copy. "Number, words, Way" is ordinary copy all the time ("20 years
 * on the Way"). So an address needs a house number, one to five street-name
 * words that each start with a capital or are an ordinal (5th, 125th), and a
 * street suffix. Common quantity words (years, hours, stars, locations) and
 * small connecting words (of, in, the) can never be a street-name word, which
 * is what keeps "Over 20 Years On The Square" intact. P.O. boxes are always
 * caught.
 *
 * Most people type to Cue in lowercase, so ticket 505 added two more passes:
 *
 * - TYPED_ADDRESS: any capitals, one to five words, a suffix that is rarely
 *   anything else ("22 mlk dr", "1420 ralph david abernathy blvd").
 * - CUED_ADDRESS: suffixes that are everyday words ("55 park place", "18 cedar
 *   court"). "10 minute drive" and "2 kids friendly place" look the same, so
 *   this one also needs a sign that it is an address: a word like "at" or
 *   "live" just before it, or nothing at all before it.
 *
 * Both skip the words people use around a count ("2 coffee shops near auburn
 * ave"), so a request keeps its meaning.
 *
 * Known misses: a street with no suffix ("1619 broadway"), and numbers written
 * as words. The Privacy Policy says the filter can miss things.
 *
 * ── Names: whole words, and never the business's own name ───────────────────
 * Owners often name the business after themselves. "Keisha's Kitchen" must
 * still read as "Keisha's Kitchen" in the about text, so any name word that is
 * also a word of the business name is left alone. The full name is removed
 * unless the business name contains the whole of it.
 *
 * Nothing here logs. The strings passing through are prompt text.
 */

/** What a removed detail becomes. The same marker sanitize.ts uses for email and phone. */
export const REDACTED = '[removed]'

/**
 * Thrown when redaction itself fails. The message is a fixed code and carries no
 * text, so a caller can catch it and close the audit row without risk of
 * storing what it was cleaning. Callers must treat it as "do not send".
 */
export class PromptRedactionError extends Error {
  constructor() {
    super('prompt_redaction_failed')
    this.name = 'PromptRedactionError'
  }
}

// ── Street addresses ──────────────────────────────────────────────────────────

/** "street" → "street|Street|STREET". The patterns are case-sensitive on purpose. */
function caseVariants(words: readonly string[]): string {
  const out = new Set<string>()
  for (const w of words) {
    const lower = w.toLowerCase()
    out.add(lower)
    out.add(lower.charAt(0).toUpperCase() + lower.slice(1))
    out.add(lower.toUpperCase())
  }
  // Longest first so "Street" wins over "St" in the alternation.
  return [...out].sort((a, b) => b.length - a.length).join('|')
}

/** Suffixes that almost never follow a number in ordinary copy. */
const STRONG_SUFFIXES = [
  'street', 'st', 'avenue', 'ave', 'av', 'boulevard', 'blvd', 'road', 'rd', 'drive', 'dr',
  'lane', 'ln', 'parkway', 'pkwy', 'highway', 'hwy', 'terrace', 'ter', 'circle', 'cir',
  'court', 'ct', 'place', 'pl', 'square', 'sq', 'trail', 'trl', 'alley', 'aly', 'plaza', 'plz',
  'expressway', 'expy', 'freeway', 'fwy', 'turnpike', 'tpke', 'crescent', 'cres',
] as const

/**
 * Suffixes that are also everyday words. Only accepted after capitalized street
 * names. "Run" and "Path" are left out: "Our 3 Kids Run The Place" is copy.
 */
const SOFT_SUFFIXES = ['way', 'pike', 'row', 'loop', 'point', 'pt', 'crossing', 'xing'] as const

/**
 * Suffixes accepted after a street name typed in any capitals ("22 mlk dr").
 * "plz" is left out: in chat it means please.
 */
const TYPED_SUFFIXES = [
  'street',
  // "4 of us in st louis" is a city
  String.raw`st(?!\.?\s+(?:louis|paul|pete|petersburg|patrick|thomas|croix|john|lucia|kitts|simons)(?![a-z]))`,
  'avenue', 'ave', 'av', 'boulevard', 'blvd', 'road', 'rd', 'lane', 'ln',
  'parkway', 'pkwy', 'highway', 'hwy', 'dr', 'pl', 'ct', 'cir', 'ter', 'trl', 'aly', 'cres',
  'expressway', 'expy', 'freeway', 'fwy', 'turnpike', 'tpke',
] as const

/** Suffixes that are everyday words in lowercase. They need an address cue. */
const CUED_SUFFIXES = [
  'drive', 'place', 'court', 'circle', 'terrace', 'square',
  String.raw`sq(?!\.?\s*(?:ft|feet|foot|mi|miles?)(?![a-z]))`, 'trail', 'alley', 'plaza',
  'crescent', 'way', 'row', 'loop', 'pike', 'point', 'crossing',
] as const

const DIRECTIONALS = [
  'n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw',
  'north', 'south', 'east', 'west', 'northeast', 'northwest', 'southeast', 'southwest',
] as const

const UNIT_WORDS = ['suite', 'ste', 'unit', 'apt', 'apartment', 'room', 'rm', 'floor', 'fl', 'bldg', 'building'] as const

/**
 * Words that can never be part of a street name. Without this, any number
 * followed by title-case marketing copy and a word like Square or Place would
 * read as an address.
 */
const NOT_STREET_WORDS = [
  'year', 'years', 'yr', 'yrs', 'hour', 'hours', 'hr', 'hrs', 'day', 'days', 'week', 'weeks',
  'month', 'months', 'minute', 'minutes', 'min', 'mins', 'star', 'stars', 'location',
  'locations', 'time', 'times', 'people', 'person', 'customer', 'customers', 'client', 'clients',
  'step', 'steps', 'reason', 'reasons', 'tip', 'tips', 'way', 'ways', 'best', 'top', 'great',
  'for', 'of', 'in', 'on', 'at', 'to', 'by', 'and', 'or', 'the', 'a', 'an', 'our', 'your',
  'my', 'we', 'us', 'is', 'are', 'with', 'from', 'off', 'percent', 'dollars', 'free',
  'kid', 'kids', 'child', 'children', 'family', 'families', 'generation', 'generations',
  'friend', 'friends', 'brother', 'brothers', 'sister', 'sisters', 'item', 'items',
] as const

/**
 * More words that show a number is a count, not a house. Only the typed passes
 * use these: with no capitals to go on, "2 coffee shops near auburn ave" and "5
 * star brunch place" have the shape of an address.
 */
const NOT_TYPED_STREET_WORDS = [
  ...NOT_STREET_WORDS,
  // where one thing is from another
  'near', 'around', 'along', 'across', 'down', 'up', 'past', 'behind', 'between', 'beside',
  'next', 'close', 'about', 'under', 'over', 'within', 'away', 'after', 'before', 'until',
  // time, distance, amount
  'am', 'pm', 'night', 'nights', 'mile', 'miles', 'block', 'blocks', 'acre', 'acres',
  'more', 'other', 'different', 'good', 'nice', 'cute', 'cheap', 'fun', 'quiet', 'chill',
  // what people ask for
  'place', 'places', 'spot', 'spots', 'shop', 'shops', 'store', 'stores', 'restaurant',
  'restaurants', 'bar', 'bars', 'cafe', 'cafes', 'salon', 'salons', 'barber', 'barbers',
  'business', 'businesses', 'event', 'events', 'stop', 'stops', 'ticket', 'tickets', 'table',
  'food', 'breakfast', 'brunch', 'lunch', 'dinner', 'coffee', 'drinks', 'date', 'party',
  'guest', 'guests', 'adult', 'adults', 'girl', 'girls', 'guy', 'guys', 'woman', 'women',
  'man', 'men', 'female', 'male', 'friend', 'friends', 'people', 'visiting', 'serving',
  'need', 'want', 'find', 'see', 'looking', 'going', 'please', 'plz',
] as const

const HOUSE_NUMBER = String.raw`\d{1,6}(?:-\d{1,6})?[A-Za-z]?`
const ORDINAL = String.raw`\d{1,4}(?:st|nd|rd|th|ST|ND|RD|TH)`
const NOT_STREET = `(?!(?:${caseVariants(NOT_STREET_WORDS)})(?![A-Za-z]))`
/** One street-name word: capitalized (or all caps) or an ordinal. */
const NAME_WORD = `${NOT_STREET}(?:${ORDINAL}|[A-Z][A-Za-z'’.-]*)`
const DIRECTIONAL = `(?:${caseVariants(DIRECTIONALS)})\\.?`
const UNIT = String.raw`(?:,?\s*(?:${caseVariants(UNIT_WORDS)})\.?\s*#?\s*[A-Za-z0-9-]+|,?\s*#\s*[A-Za-z0-9-]+)`
/** ", Detroit, MI 48201" / ", MI 48201" / ", Detroit MI". State must be two capitals. */
const CITY_STATE_ZIP = String.raw`(?:,\s*(?:[A-Z][A-Za-z.'’-]*(?:\s+[A-Z][A-Za-z.'’-]*){0,3},?\s+)?[A-Z]{2}(?:\s+\d{5}(?:-\d{4})?)?(?![A-Za-z]))`
/** Word end. A hyphen plus a letter is still the same word ("Drive-In"). */
const END = `(?![A-Za-z0-9]|-[A-Za-z])`

function addressTail(suffixes: string, cityStateZip = CITY_STATE_ZIP): string {
  return `(?:${suffixes})\\.?${END}(?:\\s+${DIRECTIONAL}${END})?${UNIT}?${cityStateZip}?`
}

const CAPITALIZED_ADDRESS = new RegExp(
  `(?<![A-Za-z0-9])${HOUSE_NUMBER}\\s+(?:${NAME_WORD}\\s+){1,5}?` +
    addressTail(caseVariants([...STRONG_SUFFIXES, ...SOFT_SUFFIXES])),
  'g'
)

const NOT_TYPED_STREET = `(?!(?:${NOT_TYPED_STREET_WORDS.join('|')})(?![A-Za-z]))`
/**
 * A street-name word in any capitals, an ordinal, or a short form with its
 * period ("dr. martin luther king jr. dr"). No other word may end in a period,
 * so a match never runs on into the next sentence.
 */
const TYPED_WORD = `${NOT_TYPED_STREET}(?:${ORDINAL}|(?:dr|jr|sr|st|rev|mt|ft|[a-z])\\.|(?:[a-z]\\.){2,}|[a-z][a-z'’-]*)`
/** A price or the tail of another number is not a house number. */
const NUMBER_START = String.raw`(?<![A-Za-z0-9$€£]|\d[.,:/-]|\b(?:since|est|est\.|established|founded|opened)\s)`
/**
 * City, state and ZIP after a typed street. These patterns ignore capitals, so
 * "22 mlk dr, we want brunch" must not read "we" as a state: only real codes
 * count, and ones that are also words (in, or, me, hi...) need a ZIP after them.
 */
const TYPED_CITY = `(?:${NOT_TYPED_STREET}[a-z][a-z.'’-]*,?\\s+){0,2}`
const TYPED_CITY_STATE_ZIP =
  `(?:,?\\s*${TYPED_CITY}(?:` +
  String.raw`[a-z]{2},?\s+\d{5}(?:-\d{4})?(?!\d)` +
  '|(?:ga|fl|nc|sc|tn|va|md|dc|ny|nj|ct|tx|ca|il|mi|mo|ms|ky|az|nv|wa|wi|mn|ar|ks|ia|ne|nm|ri|nh|vt|wv|wy|nd|sd|mt|ut|ak)(?![a-z])' +
  '))'

// Greedy on purpose: "100 old st augustine rd" must not stop at "old st".
const TYPED_ADDRESS = new RegExp(
  `${NUMBER_START}${HOUSE_NUMBER}\\s+(?:${TYPED_WORD}\\s+){1,5}` + addressTail(TYPED_SUFFIXES.join('|'), TYPED_CITY_STATE_ZIP),
  'gi'
)

const CUED_ADDRESS = new RegExp(
  // One digit only after a word that is nearly always followed by an address;
  // "at 7" is a time, so "at" needs two.
  `(?:(?<=\\b(?:address|address is|live at|lives at|living at|stay at|staying at):?\\s+)${HOUSE_NUMBER}` +
    `|(?<=^|\\b(?:at|near|from|to|by|around|past|off|is|im|i'm|on|live|living|staying|located|house|home)\\s+|@\\s*)(?=\\d{2})${HOUSE_NUMBER})` +
    `\\s+(?:${TYPED_WORD}\\s+){1,4}?` +
    addressTail(CUED_SUFFIXES.join('|'), TYPED_CITY_STATE_ZIP),
  'gi'
)

const PO_BOX = /(?<![A-Za-z0-9])(?:P\.?\s*O\.?|Post\s+Office)\s*Box\s*#?\s*\d+/gi

/**
 * Replaces US street addresses and P.O. boxes with {@link REDACTED}.
 *
 * Numbers followed by ordinary words are left alone: "open 24 hours",
 * "3 locations", "since 1998", "5 stars", "2 for 1", "Top 10", "$15".
 */
export function redactStreetAddresses(input: string): string {
  return input
    .replace(PO_BOX, REDACTED)
    .replace(TYPED_ADDRESS, REDACTED)
    .replace(CAPITALIZED_ADDRESS, REDACTED)
    .replace(CUED_ADDRESS, REDACTED)
}

// ── The owner's own name ──────────────────────────────────────────────────────

/** Shortest name word removed on its own. Two-letter words are too often real words. */
const MIN_NAME_TOKEN = 3

/**
 * Titles people put in a display name. Removing "Chef" from every description
 * because the owner calls themselves "Chef Mike" would damage the copy and
 * protect nothing.
 */
const NOT_NAME_WORDS = new Set([
  'mr', 'mrs', 'ms', 'miss', 'mx', 'dr', 'rev', 'chef', 'coach', 'the', 'and', 'owner',
  'jr', 'sr', 'ii', 'iii', 'iv',
])

const LETTER = String.raw`\p{L}\p{M}\p{N}`

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function wholeWord(term: string): RegExp {
  // A space in the name matches any run of whitespace in the text.
  const body = term.split(/\s+/).map(escapeRegExp).join('\\s+')
  return new RegExp(`(?<![${LETTER}])${body}(?![${LETTER}])`, 'giu')
}

function containsWholeWord(haystack: string, term: string): boolean {
  return wholeWord(term).test(haystack)
}

/**
 * Turns the owner's name(s) on file into the terms to remove from their text.
 *
 * - The full name, unless the business name contains all of it.
 * - Each name word of three letters or more, unless the business name contains
 *   it as a whole word, or it is a title like "Chef".
 *
 * Returns longest first, so "Keisha Brown" goes before "Brown". An empty array
 * means there is nothing to remove (no name on file).
 */
export function ownerNameTerms(
  names: readonly (string | null | undefined)[],
  businessName: string | null | undefined
): string[] {
  const business = (businessName ?? '').trim()
  const terms = new Map<string, string>()

  for (const raw of names) {
    const name = (raw ?? '').replace(/\s+/g, ' ').trim()
    if (!name) continue
    // A display name that is an email address is handled by the email pattern.
    if (name.includes('@')) continue

    const words = name
      .split(/[\s,./_-]+/u)
      .map((w) => w.replace(/^['’]+|['’]+$/gu, ''))
      .filter(Boolean)

    const fullIsOneWord = words.length <= 1
    const fullLongEnough = fullIsOneWord ? name.length >= MIN_NAME_TOKEN : true
    if (
      fullLongEnough &&
      !NOT_NAME_WORDS.has(name.toLowerCase()) &&
      !(business && containsWholeWord(business, name))
    ) {
      if (!terms.has(name.toLowerCase())) terms.set(name.toLowerCase(), name)
    }

    for (const word of words) {
      if ([...word].length < MIN_NAME_TOKEN) continue
      if (NOT_NAME_WORDS.has(word.toLowerCase())) continue
      if (!/\p{L}/u.test(word)) continue
      if (business && containsWholeWord(business, word)) continue
      if (!terms.has(word.toLowerCase())) terms.set(word.toLowerCase(), word)
    }
  }

  return [...terms.values()].sort((a, b) => b.length - a.length)
}

/**
 * Removes each term from `input` as a whole word, ignoring case. Run it on
 * owner text only, never on the business name field itself.
 */
export function redactOwnerName(input: string, terms: readonly string[]): string {
  let out = input
  for (const term of terms) {
    if (!term) continue
    out = out.replace(wholeWord(term), REDACTED)
  }
  return out
}
