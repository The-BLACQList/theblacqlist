import type { ReactNode } from 'react'
import { Link, Section, Text } from '@react-email/components'

import { HabitLayout, type HabitFooter } from '@/lib/email/templates/habit-alerts'

// Tickets 368 and 384: the two Thursday emails (habit plan B5). The Weekly Edit
// for members and the weekly note for business owners. Both are opt-in, carry
// the habit footer, and need the founder's GATE-COMMS OK before FEATURE_HABITS
// goes on. Every section is data the job read; a section with nothing in it is
// left out, and the job skips an Edit with fewer than two sections.
//
// On main (384) the Edit is This Week Near You from the account page's own
// builder (lib/account/yourWeek.ts), so the page and the email tell the same
// story, plus what is new from places the member saved. The Shop's list
// section, the footprint and The Collective's recap stay off while the Shop
// and The Collective are not open.

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function H({ children }: { children: ReactNode }) {
  return <Text style={sectionHeading}>{children}</Text>
}

function Item({ href, title, note }: { href?: string; title: string; note?: string | null }) {
  return (
    <Text style={item}>
      {href ? (
        <Link href={href} style={itemLink}>
          {title}
        </Link>
      ) : (
        title
      )}
      {note ? <span style={itemNote}>{` · ${note}`}</span> : null}
    </Text>
  )
}

// ─── The Weekly Edit ────────────────────────────────────────────────────────

export interface EditItem {
  title: string
  /** The card's label and byline: "This Week · Sat, Dec 19, 7:00 PM". */
  note: string | null
  href: string
}

export interface WeeklyEditData {
  /** The member's city, or null: then the week is last week's Featured, nationwide. */
  cityName: string | null
  /** "Thu, Dec 17 to Sun, Dec 20" */
  weekLabel: string
  /** This Week Near You's cards, the pick left for its own section. */
  week: EditItem[]
  /** One Business to Know, fixed for the member for the week. */
  business: EditItem | null
  /** New posts, deals and events from places they saved, the last 7 days. */
  saved: EditItem[]
}

export const WEEKLY_EDIT_SUBJECT = 'Your Weekly Edit From The BLACQList'

export function WeeklyEditEmail({
  data,
  buttonUrl,
  footer,
}: {
  data: WeeklyEditData
  buttonUrl: string
  footer: HabitFooter
}) {
  return (
    <HabitLayout
      preview="What is on near you this week, and new from places you saved."
      eyebrow="The Weekly Edit"
      heading="This Week on The BLACQList"
      buttonLabel="Open My Account"
      buttonUrl={buttonUrl}
      footer={footer}
    >
      {data.week.length > 0 ? (
        <Section>
          <H>{data.cityName ? `This Week Near ${data.cityName}` : 'Worth a Look This Week'}</H>
          <Text style={when}>{data.weekLabel}</Text>
          {data.week.map((c) => (
            <Item key={c.href + c.title} href={c.href} title={c.title} note={c.note} />
          ))}
        </Section>
      ) : null}

      {data.business ? (
        <Section>
          <H>One Business to Know</H>
          <Item href={data.business.href} title={data.business.title} note={data.business.note} />
        </Section>
      ) : null}

      {data.saved.length > 0 ? (
        <Section>
          <H>New From Places You Saved</H>
          {data.saved.map((c) => (
            <Item key={c.href + c.title} href={c.href} title={c.title} note={c.note} />
          ))}
        </Section>
      ) : null}
    </HabitLayout>
  )
}

/** The sections with something in them. The job skips an Edit under MIN_EDIT_SECTIONS. */
export function editSectionCount(data: WeeklyEditData): number {
  return [data.week.length > 0, !!data.business, data.saved.length > 0].filter(Boolean).length
}
export const MIN_EDIT_SECTIONS = 2

// ─── The owner's weekly note ────────────────────────────────────────────────

export interface OwnerWeeklyData {
  pageName: string
  /** Last 7 days. Null on a plan without numbers, or when the read failed. */
  stats: { views: number; saves: number } | null
  /** What Needs You shows: answer messages, check receipts, reply to reviews. */
  waiting: { label: string; detail: string; href: string }[]
  /** One Thing Today (367). */
  oneThing: { label: string; detail: string; href: string }
}

export const ownerWeeklySubject = (pageName: string) => `Your Week on The BLACQList: ${pageName}`

export function OwnerWeeklyEmail({
  data,
  buttonUrl,
  footer,
}: {
  data: OwnerWeeklyData
  buttonUrl: string
  footer: HabitFooter
}) {
  return (
    <HabitLayout
      preview={`Your week for ${data.pageName}, and one thing to try.`}
      eyebrow="Your Weekly Business Note"
      heading={`${data.pageName} This Week`}
      buttonLabel="Open Business Home"
      buttonUrl={buttonUrl}
      footer={footer}
    >
      {data.stats ? (
        <Section>
          <H>The Last 7 Days</H>
          <Item title={plural(data.stats.views, 'Page View', 'Page Views')} />
          <Item title={plural(data.stats.saves, 'Save', 'Saves')} />
        </Section>
      ) : null}

      {data.waiting.length > 0 ? (
        <Section>
          <H>Waiting for You</H>
          {data.waiting.map((w) => (
            <Item key={w.label} href={w.href} title={w.label} note={w.detail} />
          ))}
        </Section>
      ) : null}

      <Section>
        <H>One Thing to Try</H>
        <Item href={data.oneThing.href} title={data.oneThing.label} note={data.oneThing.detail} />
      </Section>
    </HabitLayout>
  )
}

// ─── Styles ─────────────────────────────────────────────────────────────────

const sectionHeading: React.CSSProperties = {
  color: '#08080A',
  fontSize: '13px',
  fontWeight: '700',
  letterSpacing: '0.06em',
  margin: '20px 0 8px',
  textTransform: 'uppercase',
}
const when: React.CSSProperties = { color: '#595758', fontSize: '13px', margin: '-4px 0 10px' }
const item: React.CSSProperties = {
  color: '#08080A',
  fontSize: '15px',
  fontWeight: '600',
  lineHeight: '1.4',
  margin: '0 0 8px',
  paddingLeft: '12px',
  borderLeft: '3px solid #C4A065',
}
const itemLink: React.CSSProperties = { color: '#08080A', textDecoration: 'underline' }
const itemNote: React.CSSProperties = { color: '#595758', fontWeight: '400' }
