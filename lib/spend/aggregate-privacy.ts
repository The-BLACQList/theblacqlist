/**
 * The one definition of the community-aggregate privacy threshold.
 *
 * The method page and the Privacy Policy promise the community that a total only
 * shows once enough receipts AND enough different people are behind it. The
 * numbers behind that promise live in exactly one place, and every surface that
 * publishes a total reads them from here. Before this module the threshold was a
 * bare `.gte('transaction_count', 5)` on a single query in
 * `app/api/flow-map/summary/route.ts`, and the other per-entity queries carried
 * nothing — a business with one receipt was published by name, with its exact
 * dollar total and `transaction_count: 1`.
 *
 * What the threshold does and does not cover:
 *
 * - **Per-entity totals are gated.** A named business, city or category is only
 *   published once at least `AGGREGATE_MIN_TRANSACTIONS` counted receipts from at
 *   least `AGGREGATE_MIN_CONTRIBUTORS` different people point at it. Naming an
 *   entity next to a dollar figure is the disclosure that matters; below the
 *   threshold it approaches "here is one person's receipt."
 * - **Community-wide totals wait for the same bar (ticket 286, founder
 *   2026-11-25).** A total names no one, but with one counted receipt the total
 *   IS that receipt. Until the bar is met site-wide, Spent, Receipts and the
 *   Latest list are not published anywhere. `communityTotals` is the only way a
 *   surface turns counted rows into totals.
 *
 * People, not only receipts (ticket 493, founder 2026-12-24). `transaction_count`
 * on `flow_nodes` counts receipts, so five receipts from one person used to clear
 * the bar. The people are counted from the receipts themselves by
 * `readCountedSpend`, and `lib/spend/publishable-spend.ts` turns that into the
 * businesses and cities that may be published. A count on its own is never enough
 * to publish a row: go through that module.
 *
 * Two honest limits. A person is counted by account, so one person with two
 * accounts counts as two. Receipts left behind by deleted accounts can't be told
 * apart, so together they count as one person, and a total can go away after
 * someone leaves.
 */
export const AGGREGATE_MIN_TRANSACTIONS = 5

/**
 * How many different people must be behind a published total (ticket 493). Each
 * person brings at least one receipt, so words that name only the people
 * ("once 5 different people have a counted receipt") are complete as long as
 * this is not below `AGGREGATE_MIN_TRANSACTIONS`.
 */
export const AGGREGATE_MIN_CONTRIBUTORS = 5

/**
 * The bar for drawing a connection on the Collective (ticket 250, founder
 * 2026-11-21: "line at 1, $ at 5").
 *
 * A line says only "a counted receipt landed here". It carries no amount and
 * no count, and every linked business below `AGGREGATE_MIN_TRANSACTIONS` is
 * drawn the same size, so the line itself cannot point to how much one
 * shopper spent. Every dollar or count figure stays gated at
 * `AGGREGATE_MIN_TRANSACTIONS` receipts from `AGGREGATE_MIN_CONTRIBUTORS`
 * different people.
 *
 * Only `/flow-map` reads business nodes at this bar, and
 * `buildSiloBusinesses` zeroes the figures for any row under the aggregate
 * bar before the rows leave the server.
 */
export const LINK_MIN_TRANSACTIONS = 1

/** A row that carries a transaction count. Structural, so it fits every caller. */
type CountedRow = { transaction_count: number }

/** A counted receipt, with the opaque person number `readCountedSpend` gives it. */
type PersonRow = { person: number }

/**
 * True when these receipts may be added up and published: enough receipts, from
 * enough different people. The one test for any group of counted receipts, be it
 * a business, a city, a category or the whole community.
 */
export function clearsPrivacyBar(rows: readonly PersonRow[]): boolean {
  return (
    rows.length >= AGGREGATE_MIN_TRANSACTIONS &&
    new Set(rows.map((r) => r.person)).size >= AGGREGATE_MIN_CONTRIBUTORS
  )
}

/**
 * True when a per-entity aggregate has enough receipts behind it. Half of the
 * bar: `flow_nodes` can't say how many people they came from, so a row also needs
 * its id in `publishableIds` (lib/spend/publishable-spend.ts).
 *
 * Use this for anything computed in memory. For anything read from the database,
 * prefer pushing the bound into the query with `applyAggregateThreshold` so
 * sub-threshold rows never leave Postgres and never eat into a `.limit()`.
 */
export function meetsAggregateThreshold(row: CountedRow): boolean {
  return row.transaction_count >= AGGREGATE_MIN_TRANSACTIONS
}

/** True when a business has enough counted receipts to draw its line (ticket 250). */
export function meetsLinkThreshold(row: CountedRow): boolean {
  return row.transaction_count >= LINK_MIN_TRANSACTIONS
}

export interface CommunityTotals {
  amountCents: number
  receipts: number
  businesses: number
}

/**
 * The community-wide totals, or `null` while too few receipts, or too few
 * people, are counted to publish them (tickets 286 and 493). `null` means "not
 * published yet". Never show it as 0 or $0: receipts may be counted.
 */
export function communityTotals(
  rows: readonly { amount_cents: number; listing_id: string | null; person: number }[]
): CommunityTotals | null {
  if (!clearsPrivacyBar(rows)) return null
  return {
    amountCents: rows.reduce((sum, r) => sum + r.amount_cents, 0),
    receipts: rows.length,
    businesses: new Set(rows.map((r) => r.listing_id).filter(Boolean)).size,
  }
}

/** The held-state words, so the number always comes from the constant (ticket 286). */
export const TOTALS_HELD_NOTE = `Totals show once ${AGGREGATE_MIN_CONTRIBUTORS} different people have a counted receipt.`

/** Drops every per-entity row that has not cleared the threshold. */
export function filterToPublishable<T extends CountedRow>(rows: readonly T[]): T[] {
  return rows.filter(meetsAggregateThreshold)
}

/**
 * Pushes the threshold into a PostgREST query builder.
 *
 * Generic over the builder type so it works with any `.gte()`-bearing chain
 * without importing Supabase's internal generics. Chain it before `.order()` and
 * `.limit()` — filtering in the database means a `.limit(10)` returns ten
 * publishable rows rather than ten rows of which some are then discarded.
 */
export function applyAggregateThreshold<T extends { gte(column: string, value: number): T }>(
  query: T
): T {
  return query.gte('transaction_count', AGGREGATE_MIN_TRANSACTIONS)
}
