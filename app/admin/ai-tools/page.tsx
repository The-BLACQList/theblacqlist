import type { Metadata } from 'next'
import { Words } from '@/components/admin/refresh/form'
import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import { AdminCount, AdminEmpty, AdminTable, storedWord } from '@/components/admin/AdminKit'
import { CARD_TITLE, CELL, NOTE, PANEL, STAT } from '@/components/admin/adminClasses'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill } from '@/components/signed-in/kit/StatusPill'
import { PROMPT_TEMPLATES } from '@/lib/ai/prompts'

export const metadata: Metadata = { title: 'AI Tools' }

function formatRelativeTime(ts: string): string {
  const diff = Date.now() - new Date(ts).getTime()
  const mins = Math.floor(diff / 60_000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  return `${days}d ago`
}

function StatCard({ label, value }: { label: string; value: number | string }) {
  return (
    <div className={`${PANEL} px-5 py-4`}>
      <p className={STAT.label}>{label}</p>
      <p className={STAT.value}>{value}</p>
    </div>
  )
}

const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-700',
  approved: 'bg-blue-100 text-blue-700',
  applied: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
  expired: 'bg-charcoal/10 text-charcoal-soft',
}

export default async function AdminAiToolsPage() {
  await requireAdmin()

  const serviceClient = createServiceClient()

  const [totalResult, pendingResult, approvedResult, appliedResult, recentResult] =
    await Promise.all([
      serviceClient.from('ai_suggestions').select('id', { count: 'exact', head: true }),

      serviceClient
        .from('ai_suggestions')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pending'),

      serviceClient
        .from('ai_suggestions')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'approved'),

      serviceClient
        .from('ai_suggestions')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'applied'),

      serviceClient
        .from('ai_suggestions')
        .select('id, listing_id, agent_type, suggestion_type, status, created_at')
        .order('created_at', { ascending: false })
        .limit(50),
    ])

  const total = totalResult.count ?? 0
  const pending = pendingResult.count ?? 0
  const approved = approvedResult.count ?? 0
  const applied = appliedResult.count ?? 0
  const recent = recentResult.data ?? []

  const promptKeys = Object.keys(PROMPT_TEMPLATES) as Array<keyof typeof PROMPT_TEMPLATES>

  return (
    <div className="space-y-6">
      <PageHeader title="AI Tools" sub="Platform AI system status and suggestion review." />

      {/* System status */}
      <div className={`${PANEL} px-5 py-4 flex items-center gap-3`}>
        <div
          className="size-2.5 rounded-full bg-amber-400 shrink-0 look-new:bg-ink"
          aria-hidden="true"
        />
        <div>
          <p className="font-subhead text-sm font-semibold text-brand-black look-new:text-base look-new:text-ink">
            <Words today="Provider: Mock mode — No AI provider connected">
              Mock Mode · No AI Provider Connected
            </Words>
          </p>
          <p className={`${NOTE} mt-0.5`}>
            The Anthropic API is not configured. All suggestions are generated from mock data. See{' '}
            <span className="font-mono">docs/blacqlist/ai/ai-agent-roadmap.md</span> for V2 Provider
            phase gates.
          </p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard label="Total Suggestions" value={total.toLocaleString()} />
        <StatCard label="Pending Review" value={pending.toLocaleString()} />
        <StatCard label="Approved" value={approved.toLocaleString()} />
        <StatCard label="Applied to Listings" value={applied.toLocaleString()} />
      </div>

      {/* Recent suggestions table */}
      <div className="rounded-xl border border-charcoal/10 bg-white overflow-hidden look-new:overflow-visible look-new:rounded-none look-new:border-0 look-new:bg-transparent">
        <div className="px-5 py-4 border-b border-charcoal/10 look-new:border-0 look-new:px-0 look-new:pb-3 look-new:pt-2">
          <h2 className={`${CARD_TITLE} text-sm`}>
            <span className="look-new:hidden">Recent Suggestions (Last 50)</span>
            <span className="hidden look-new:inline">Last 50 Suggestions</span>
          </h2>
        </div>

        {recent.length === 0 ? (
          <AdminEmpty
            heading="h3"
            compact
            title="No Suggestions Yet"
            body="Suggestions show here once an AI tool makes one."
            plain="No suggestions yet. Suggestions appear here once AI agents generate them."
            plainBox="px-5 py-8 text-center"
            plainBody="font-body text-sm text-charcoal-soft"
          />
        ) : (
          <AdminTable
            caption="Recent Suggestions"
            showCaption={false}
            rows={recent}
            rowKey={(row) => row.id}
            plain={{
              panel: 'overflow-x-auto',
              headRow: 'border-b border-charcoal/10 bg-pale-lavender/30',
              head: 'px-5 py-3 font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide',
              cell: 'px-5 py-3',
              row: 'hover:bg-pale-lavender/10 transition-colors',
            }}
            columns={[
              {
                key: 'listing',
                head: 'Listing',
                rowHeader: true,
                cellClass: 'font-mono text-[11px] text-charcoal-faint max-w-[120px] truncate',
                cell: (row) => (
                  <span className="look-new:font-mono look-new:text-sm look-new:text-ink">
                    {row.listing_id ? (
                      row.listing_id.slice(0, 8) + '…'
                    ) : (
                      <Words today="—">None</Words>
                    )}
                  </span>
                ),
              },
              {
                key: 'agent',
                head: 'Agent',
                hideBelow: 'md',
                cell: (row) => <span className={CELL.text}>{storedWord(row.agent_type)}</span>,
              },
              {
                key: 'type',
                head: 'Type',
                cell: (row) => (
                  <span className="font-mono text-xs text-brand-black look-new:font-subhead look-new:text-sm look-new:text-ink">
                    {storedWord(row.suggestion_type)}
                  </span>
                ),
              },
              {
                key: 'status',
                head: 'Status',
                cell: (row) => (
                  <StatusPill
                    status={row.status}
                    plain={`px-2 py-0.5 rounded-full font-subhead text-[11px] font-semibold ${
                      STATUS_STYLES[row.status] ?? 'bg-charcoal/10 text-charcoal-soft'
                    }`}
                  />
                ),
              },
              {
                key: 'when',
                head: 'When',
                align: 'right',
                cellClass: 'whitespace-nowrap',
                cell: (row) => (
                  <span className={CELL.text}>{formatRelativeTime(row.created_at)}</span>
                ),
              },
            ]}
          />
        )}
      </div>

      {/* Prompt templates */}
      <div className={`${PANEL} overflow-hidden`}>
        <div className="px-5 py-4 border-b border-charcoal/10 look-new:border-[#E7E6EB]">
          <h2 className={`${CARD_TITLE} text-sm`}>
            Prompt Templates
            <AdminCount n={promptKeys.length} />
          </h2>
          <p className={`${NOTE} mt-0.5`}>
            Defined in <span className="font-mono">lib/ai/prompts.ts</span>
            <Words today=" — no API calls, string constants only.">
              . Text only, no API calls.
            </Words>
          </p>
        </div>
        <ul className="divide-y divide-charcoal/5 look-new:divide-[#E7E6EB]">
          {promptKeys.map((key) => (
            <li key={key} className="px-5 py-3">
              <span className="font-mono text-xs text-brand-black look-new:break-words look-new:text-sm look-new:text-ink">
                {key}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* Roadmap */}
      <div className={`${PANEL} px-6 py-5`}>
        <h2 className={`${CARD_TITLE} text-sm mb-2`}>AI Agent Roadmap</h2>
        <div className="space-y-1.5">
          {[
            {
              phase: 'Foundation (now)',
              next: 'Foundation · Now',
              detail: 'Data model, checklist, placeholder UI, prompt templates — no API calls',
              nextDetail:
                'Data model, checklist, placeholder UI and prompt templates. No API calls.',
            },
            { phase: 'V2 Mock', detail: 'Hardcoded mock suggestions; approval workflow active' },
            {
              phase: 'V2 Provider',
              detail: 'Anthropic API connected; real generation; audit log live',
            },
            {
              phase: 'V3 Autonomous',
              detail: 'Background agents; ai_agent_runs table; continuous curation',
            },
          ].map(({ phase, next, detail, nextDetail }) => (
            <div
              key={phase}
              className="flex items-start gap-3 look-new:max-md:flex-col look-new:max-md:gap-0"
            >
              <span className="font-subhead text-xs font-semibold text-charcoal-soft w-36 shrink-0 mt-0.5 look-new:text-base look-new:text-ink">
                {next ? <Words today={phase}>{next}</Words> : phase}
              </span>
              <span className={NOTE}>
                {nextDetail ? <Words today={detail}>{nextDetail}</Words> : detail}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
