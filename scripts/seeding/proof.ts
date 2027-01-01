/**
 * National seeding (ticket 507): what a business needs when no government list
 * names it. Pure, so the rules can be tested offline.
 */

export interface Finding {
  name: string
  kind: string
  town: string
  state: string
  zip: string | null
  website: string
  /** The page and exact words saying the business, or its owner, is Black. */
  owned_url: string
  owned_quote: string
  /** True when those words are the owner's own: an interview, press release or sponsored post. */
  own_words?: boolean
  /** The page and exact words tying that person to this business. */
  owner_url: string
  owner_quote: string
  /** Something it did in 2025, 2026 or 2027. */
  active_url: string
  active_quote: string
  /** The owner's federal clinician number, for medical and dental practices. */
  npi: string | null
  medical: boolean
  /** Which quotes a person opened and read when the script couldn't. */
  read_by_hand?: ('owned' | 'owner' | 'active')[]
}

const squash = (s: string) => s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '')

/** "Minority-owned" isn't enough, and neither is a street called Black. */
const SAYS_BLACK = /\b(black|african[- ]americans?|afro[- ]\w+)\b/i

/** What is missing from the proof, one line each. Page text is null when we couldn't read it. */
export function proofProblems(
  f: Finding,
  pages: { owned: string | null; owner: string | null; active: string | null },
  npiActive: boolean
): string[] {
  const problems: string[] = []
  for (const part of ['owned', 'owner', 'active'] as const) {
    if (f.read_by_hand?.includes(part)) continue
    const quote = squash(f[`${part}_quote`])
    const page = pages[part]
    if (page === null) problems.push(`could not read the ${part} page`)
    else if (quote.length < (part === 'active' ? 8 : 12) || !squash(page).includes(quote)) problems.push(`the ${part} words are not on its page`)
  }
  if (!SAYS_BLACK.test(f.owned_quote)) problems.push('nothing says Black-owned in words')
  if (!/\b202[567]\b/.test(f.active_quote)) problems.push('no 2025, 2026 or 2027 date')
  if (f.medical && !npiActive) problems.push('the owner is not active in the clinician registry')
  return problems
}
