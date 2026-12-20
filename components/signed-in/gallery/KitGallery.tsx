import Link from 'next/link'

import { COLOR, FOCUS_RING, TYPE } from '@/components/account/refresh/look'
import { Card } from '@/components/signed-in/kit/Card'
import { DataTable, type Column } from '@/components/signed-in/kit/DataTable'
import { Disclosure } from '@/components/signed-in/kit/Disclosure'
import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { FilterTabs } from '@/components/signed-in/kit/FilterTabs'
import { Checklist, ErrorSummary, Field, FormSection, fieldClass } from '@/components/signed-in/kit/FormSection'
import { ListRow, ListRows } from '@/components/signed-in/kit/ListRow'
import { Notice } from '@/components/signed-in/kit/Notice'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatGrid } from '@/components/signed-in/kit/StatTile'
import { StatusPill, type StatusKind } from '@/components/signed-in/kit/StatusPill'
import { Switch } from '@/components/signed-in/kit/Switch'
import { Tag } from '@/components/signed-in/kit/Tag'

import { LookSwitch } from './LookSwitch'
import { UndoDemo } from './UndoDemo'

/**
 * Ticket 417: the signed-in kit gallery on /account/look-preview. Shown only
 * while FEATURE_SIGNED_IN_REFRESH is on, so Production's preview page (on
 * through FEATURE_ACCOUNT_REFRESH) does not change. Every name is a sample.
 */

interface Claim {
  id: string
  place: string
  person: string
  sent: string
  status: string
  tags: string[]
}

const CLAIMS: Claim[] = [
  { id: 'c1', place: 'Peach & Rye Kitchen', person: 'Dana W.', sent: 'Dec 19', status: 'pending', tags: ['Food & Dining'] },
  { id: 'c2', place: 'Kiln & Clay Studio', person: 'Marcus T.', sent: 'Dec 18', status: 'under_review', tags: ['Arts', 'Classes'] },
  { id: 'c3', place: 'Sable & Steam', person: 'Ife O.', sent: 'Dec 16', status: 'approved', tags: ['Coffee'] },
  { id: 'c4', place: 'Ember Room', person: 'Jordan P.', sent: 'Dec 15', status: 'rejected', tags: ['Bars'] },
]

const COLUMNS: Column<Claim>[] = [
  { key: 'place', head: 'Place', cell: (c) => c.place, rowHeader: true },
  { key: 'person', head: 'Claimed By', cell: (c) => c.person, hideBelow: 'md' },
  { key: 'sent', head: 'Sent', cell: (c) => c.sent, hideBelow: 'lg' },
  {
    key: 'tags',
    head: 'Category',
    cell: (c) => (
      <span className="flex flex-wrap gap-1.5">
        {c.tags.map((t) => (
          <Tag key={t}>{t}</Tag>
        ))}
      </span>
    ),
    hideBelow: 'lg',
  },
  { key: 'status', head: 'Status', cell: (c) => <StatusPill status={c.status} /> },
]

const HERE = '/account/look-preview'
const SWATCHES: [keyof typeof COLOR, string][] = [
  ['ground', 'Ground'],
  ['line', 'Line'],
  ['edge', 'Edge'],
  ['inset', 'Inset'],
  ['ink', 'Ink'],
  ['charcoal', 'Charcoal'],
  ['amber', 'Amber · Links on Light'],
  ['nearBlack', 'Near-Black'],
  ['gold', 'Gold · On Dark Only'],
  ['danger', 'Danger · Outline Only'],
  ['track', 'Track'],
]
const KINDS: [StatusKind, string][] = [
  ['waiting', 'Pending'],
  ['done', 'Approved'],
  ['no', 'Rejected'],
  ['plain', 'Withdrawn'],
]

const link = `inline-flex min-h-11 items-center font-subhead text-base font-semibold text-amber underline underline-offset-4 ${FOCUS_RING}`

export function KitGallery() {
  return (
    <section aria-labelledby="kit-gallery-title" className="grid gap-6" data-testid="kit-gallery">
      <div className="grid gap-2">
        <p className={TYPE.eyebrow}>Ticket 417</p>
        <h2 id="kit-gallery-title" className={TYPE.h2}>
          The Signed-In Kit
        </h2>
        <p className="max-w-prose font-body text-base text-charcoal">
          The parts every account, business, Shop and admin page will share. Switch between the new look and today’s
          look: with the new switch off, pages look the same as now.
        </p>
      </div>

      <LookSwitch>
        <Card title="Type" titleId="kit-type">
          <div className="grid gap-3">
            <p className={TYPE.eyebrow}>Eyebrow · Inter 600 13</p>
            <p className={TYPE.h1}>Page Title · Jost 500 32</p>
            <p className={TYPE.h2}>Section Title · Jost 500 24</p>
            <p className={TYPE.cardTitle}>Section Title in a Card · Jost 500 20</p>
            <p className={TYPE.rowTitle}>Row and Card Title · Inter 600 16</p>
            <p className={TYPE.body}>Body · 16 on 24. Every sentence that explains something is this size.</p>
            <p className={TYPE.meta}>Meta · 14</p>
            <p className={TYPE.caption}>Caption · 13</p>
            <p className={`${TYPE.floor} text-charcoal`}>Floor · 12, for table heads, pills and badges only</p>
          </div>
        </Card>

        <Card title="Colour" titleId="kit-colour">
          <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 md:grid-cols-4">
            {SWATCHES.map(([k, name]) => (
              <li key={k} className="flex min-w-0 items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="size-8 shrink-0 rounded-lg border border-[#E7E6EB]"
                  style={{ background: COLOR[k] }}
                />
                <span className="grid min-w-0">
                  <span className="font-subhead text-sm font-semibold text-ink">{name}</span>
                  <span className="font-subhead text-[13px] text-charcoal">{COLOR[k]}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="No Gold on Light" titleId="kit-gold" sub="On light, links and actions are Amber. Gold appears only on a dark card.">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="grid gap-2 rounded-xl border border-[#E7E6EB] bg-white p-4">
              <p className={TYPE.rowTitle}>On Light</p>
              <Link href={HERE} className={link}>
                See All Receipts
              </Link>
            </div>
            <div className="grid gap-2 rounded-xl p-4" style={{ background: COLOR.nearBlack }}>
              <p className="font-subhead text-base font-semibold text-white">On Dark</p>
              <Link
                href={HERE}
                className={`inline-flex min-h-11 items-center font-subhead text-base font-semibold underline underline-offset-4 ${FOCUS_RING}`}
                style={{ color: COLOR.gold }}
              >
                See All Receipts
              </Link>
            </div>
          </div>
        </Card>

        <div className="grid min-w-0 gap-5" data-testid="kit-admin">
          <PageHeader
            eyebrow="Admin"
            title="Claims"
            sub="People asking to manage a page. Sample rows."
            back={{ href: HERE, label: 'Overview' }}
          />
          <FilterTabs
            label="Claim Status"
            current={`${HERE}?status=pending`}
            all={{ label: 'All', href: HERE, count: 4 }}
            tabs={[
              { label: 'Pending', href: `${HERE}?status=pending`, count: 2 },
              { label: 'Approved', href: `${HERE}?status=approved`, count: 1 },
              { label: 'Rejected', href: `${HERE}?status=rejected`, count: 1 },
              { label: 'Withdrawn', href: `${HERE}?status=withdrawn`, count: 0 },
            ]}
          />
          <DataTable
            caption="Pending Claims"
            columns={COLUMNS}
            rows={CLAIMS}
            rowKey={(c) => c.id}
            current="c2"
            action={{
              head: 'Action',
              cell: (c) => (
                <Link href={HERE} aria-label={`Review: ${c.place}`} className={link}>
                  Review
                </Link>
              ),
            }}
          />
        </div>

        <Card
          title="Undo and Move Back to Pending"
          titleId="kit-undo"
          sub="Approve or Reject a sample row. Undo lasts 10 seconds and pauses while you hover or focus it."
        >
          <UndoDemo />
        </Card>

        <Card title="List Rows" titleId="kit-rows" pad={false}>
          <ListRows label="Sample Saved Places">
            <ListRow title="Peach & Rye Kitchen" href={HERE} sub="Saved Dec 19" meta="Atlanta" />
            <ListRow title="Kiln & Clay Studio" href={HERE} sub="Saved Dec 12" meta="Decatur" current />
            <ListRow title="Sable & Steam" href={HERE} sub="Saved Nov 30" meta="East Point" />
          </ListRows>
        </Card>

        <StatGrid
          stats={[
            { label: 'Page Views', value: 1284, sub: 'Last 30 days', delta: { dir: 'up', text: '12% More' } },
            { label: 'Taps on Your Page', value: 96, sub: 'Last 30 days', delta: { dir: 'down', text: '4% Fewer' } },
            { label: 'Saves', value: 41, sub: 'All time' },
            { label: 'Reviews', value: 0, sub: 'All time' },
          ]}
        />

        <EmptyState
          title="No Receipts Yet"
          body="Receipts you send show up here, with their status."
          actions={
            <Link href={HERE} className={link}>
              Send a Receipt
            </Link>
          }
        />

        <div className="grid gap-3">
          <Notice title="Heads Up">Changes show on your page within a minute.</Notice>
          <Notice title="We Couldn’t Save That" tone="problem" action={<Link href={HERE} className={link}>Try Again</Link>}>
            Your connection dropped. Nothing was lost.
          </Notice>
        </div>

        <FormSection id="kit-form" title="Form Parts" sub="One error look, hints under labels, Optional on the few optional fields.">
          <ErrorSummary errors={[{ id: 'kit-price', message: 'Enter a price above $0.' }]} />
          <div className="grid gap-5 md:grid-cols-2">
            <Field id="kit-name" label="Name" hint="Hints sit under the label, never in the field.">
              {(p) => <input {...p} className={fieldClass(false)} defaultValue="Classic Pound Cake" />}
            </Field>
            <Field id="kit-tags" label="Tags" optional>
              {(p) => <input {...p} className={fieldClass(false)} />}
            </Field>
            <Field id="kit-price" label="Price" hint="In dollars, before shipping." error="Enter a price above $0.">
              {(p) => <input {...p} inputMode="decimal" className={fieldClass(true)} defaultValue="0" />}
            </Field>
            <Field id="kit-about" label="About This Item">
              {(p) => <textarea {...p} className={fieldClass(false, true)} />}
            </Field>
          </div>
          <Switch id="kit-unlimited" label="Unlimited" sub="Never runs out of stock." />
          <Checklist
            label="Ready to List"
            items={[
              { label: 'Name', done: true },
              { label: 'Main Photo', done: true },
              { label: 'Price', done: false },
            ]}
          />
          <Disclosure>
            <Field id="kit-sku" label="SKU" optional hint="Your own code for this item.">
              {(p) => <input {...p} className={fieldClass(false)} />}
            </Field>
          </Disclosure>
        </FormSection>

        <Card title="Status Pills" titleId="kit-pills" sub="Four kinds, each with a word and an icon, never colour alone.">
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {KINDS.map(([kind, word]) => (
              <li key={kind}>
                <StatusPill status={word.toLowerCase()} label={word} kind={kind} />
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Chart Values" titleId="kit-hidden" sub="A chart’s numbers as a table for screen readers, inside a hidden div.">
          <p className={TYPE.meta}>The table below is hidden on screen and read aloud.</p>
          <DataTable
            hidden
            caption="Page Views by Weekday"
            columns={[
              { key: 'day', head: 'Day', cell: (d: { day: string; v: number }) => d.day, rowHeader: true },
              { key: 'v', head: 'Average Views', cell: (d: { day: string; v: number }) => d.v, align: 'right' },
            ]}
            rows={[
              { day: 'Friday', v: 52 },
              { day: 'Saturday', v: 71 },
              { day: 'Sunday', v: 48 },
            ]}
            rowKey={(d) => d.day}
          />
        </Card>
      </LookSwitch>
    </section>
  )
}
