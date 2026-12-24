/**
 * Weekly claims and new pages by source (ticket 485). Pure calculation: no
 * database, no clock. scripts/ops/claim-sources.ts reads production (read-only)
 * and passes rows in.
 *
 * Counts only. No name, email, business or id comes out of here.
 *
 *   'none'     the person arrived with no campaign tag
 *   'unknown'  no source was saved: made before 485 shipped, or the save failed
 *
 * Testers and the team are left out, as in the weekly key numbers.
 */

import { isoWeekStart, ymd } from './weeklyKpis'

export type Kind = 'claim' | 'new_page'

/** A claim, or a business or creator page an owner started. */
export interface ItemRow {
  id: string
  user_id: string | null
  created_at: string
}

export interface SourceRow {
  claim_id: string | null
  listing_id: string | null
  utm_source: string
  utm_campaign: string | null
  utm_content: string | null
  referrer_host: string | null
}

export interface CountRow {
  week: string
  kind: Kind
  utm_source: string
  utm_campaign: string
  utm_content: string
  count: number
}

export interface ClaimSourceReport {
  rows: CountRow[]
  /** For 'none' only: which site sent them, most first. '(direct)' is no site. */
  noneByHost: Array<{ kind: Kind; host: string; count: number }>
}

export interface ClaimSourceInput {
  claims: readonly ItemRow[]
  pages: readonly ItemRow[]
  sources: readonly SourceRow[]
  excludedUserIds: ReadonlySet<string>
}

export function buildClaimSources(input: ClaimSourceInput, weeks: readonly Date[]): ClaimSourceReport {
  const inReport = new Set(weeks.map(ymd))
  const sourceOf = new Map<string, SourceRow>()
  for (const s of input.sources) {
    if (s.claim_id) sourceOf.set(`claim:${s.claim_id}`, s)
    if (s.listing_id) sourceOf.set(`new_page:${s.listing_id}`, s)
  }

  const counts = new Map<string, CountRow>()
  const hosts = new Map<string, { kind: Kind; host: string; count: number }>()

  const add = (kind: Kind, item: ItemRow): void => {
    if (item.user_id && input.excludedUserIds.has(item.user_id)) return
    const week = ymd(isoWeekStart(new Date(item.created_at)))
    if (!inReport.has(week)) return

    const s = sourceOf.get(`${kind}:${item.id}`)
    const row: Omit<CountRow, 'count'> = {
      week,
      kind,
      utm_source: s?.utm_source ?? 'unknown',
      utm_campaign: s?.utm_campaign ?? '',
      utm_content: s?.utm_content ?? '',
    }
    const key = JSON.stringify(row)
    const seen = counts.get(key)
    if (seen) seen.count++
    else counts.set(key, { ...row, count: 1 })

    if (s?.utm_source === 'none') {
      const host = s.referrer_host ?? '(direct)'
      const h = hosts.get(`${kind}:${host}`)
      if (h) h.count++
      else hosts.set(`${kind}:${host}`, { kind, host, count: 1 })
    }
  }

  for (const c of input.claims) add('claim', c)
  for (const p of input.pages) add('new_page', p)

  return {
    rows: [...counts.values()].sort(
      (a, b) =>
        a.week.localeCompare(b.week) ||
        a.kind.localeCompare(b.kind) ||
        b.count - a.count ||
        a.utm_source.localeCompare(b.utm_source) ||
        a.utm_campaign.localeCompare(b.utm_campaign) ||
        a.utm_content.localeCompare(b.utm_content)
    ),
    noneByHost: [...hosts.values()].sort(
      (a, b) => a.kind.localeCompare(b.kind) || b.count - a.count || a.host.localeCompare(b.host)
    ),
  }
}

const COLUMNS = ['week', 'kind', 'utm_source', 'utm_campaign', 'utm_content', 'count'] as const

/** Tags are cleaned to [a-z0-9._~+-] before they are saved, so no cell needs quoting. */
export function claimSourcesCsv(rows: readonly CountRow[]): string {
  return [COLUMNS.join(','), ...rows.map((r) => COLUMNS.map((c) => r[c]).join(','))].join('\n') + '\n'
}

const LABEL: Record<Kind, string> = { claim: 'Claims', new_page: 'New pages' }

export function claimSourcesSummary(report: ClaimSourceReport, weeks: readonly Date[]): string[] {
  const first = weeks[0]
  const last = weeks[weeks.length - 1]
  if (!first || !last) return ['No complete week to report.']
  const lines = [`Weeks starting ${ymd(first)} to ${ymd(last)} (Monday, UTC). Testers and team left out.`]
  for (const kind of ['claim', 'new_page'] as const) {
    const bySource = new Map<string, number>()
    for (const r of report.rows)
      if (r.kind === kind) bySource.set(r.utm_source, (bySource.get(r.utm_source) ?? 0) + r.count)
    const total = [...bySource.values()].reduce((a, b) => a + b, 0)
    const parts = [...bySource].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    lines.push(`${LABEL[kind]}: ${total}${total ? ` (${parts.map(([s, n]) => `${s} ${n}`).join(', ')})` : ''}`)
    const none = report.noneByHost.filter((h) => h.kind === kind)
    if (none.length) lines.push(`  none, by sending site: ${none.map((h) => `${h.host} ${h.count}`).join(', ')}`)
  }
  lines.push("'none' = no campaign tag. 'unknown' = no source saved, such as before capture went live.")
  return lines
}
