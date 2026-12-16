import type { ReactNode } from 'react'
import { Link, Section, Text } from '@react-email/components'

import { HabitLayout, type HabitFooter } from '@/lib/email/templates/habit-alerts'

// Ticket 368: the two Thursday emails (habit plan B5). The Weekly Edit for
// members and the weekly note for business owners. Both are opt-in, carry the
// habit footer, and need the founder's GATE-COMMS OK before FEATURE_HABITS
// goes on. Every section is data the job read; a section with nothing in it is
// left out, and the job skips an Edit with fewer than two sections.

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function H({ children }: { children: ReactNode }) {
  return <Text style={sectionHeading}>{children}</Text>
}

function P({ children }: { children: ReactNode }) {
  return <Text style={paragraph}>{children}</Text>
}

function Item({ href, title, note }: { href?: string; title: string; note?: string }) {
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

export interface WeeklyEditData {
  /** Saved lists with new options since the last visit, up to 3. */
  newSince: { listName: string; count: number }[]
  newSinceUrl: string
  /** Events near the member's home city, Thursday to Sunday, up to 3. */
  weekend: { name: string; when: string; href: string }[]
  cityName: string | null
  /** One earned Featured business. */
  business: { name: string; href: string } | null
  /** The member's own Counted Spend, all time. */
  footprint: { amount: string; businesses: number; url: string } | null
  /** First Thursday of the month: last month on The Collective, held under 5 receipts. */
  collective: { month: string; amount: string; receipts: number; businesses: number; url: string } | null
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
      preview="What is new on your lists and near you this week."
      eyebrow="The Weekly Edit"
      heading="This Week on The BLACQList"
      buttonLabel="Open The BLACQList"
      buttonUrl={buttonUrl}
      footer={footer}
    >
      {data.newSince.length > 0 ? (
        <Section>
          <H>New Since You Last Looked</H>
          {data.newSince.map((l) => (
            <Item
              key={l.listName}
              href={data.newSinceUrl}
              title={l.listName}
              note={plural(l.count, 'new option', 'new options')}
            />
          ))}
        </Section>
      ) : null}

      {data.weekend.length > 0 ? (
        <Section>
          <H>{data.cityName ? `This Weekend Near ${data.cityName}` : 'This Weekend'}</H>
          {data.weekend.map((e) => (
            <Item key={e.href} href={e.href} title={e.name} note={e.when} />
          ))}
        </Section>
      ) : null}

      {data.business ? (
        <Section>
          <H>One Business to Know</H>
          <Item href={data.business.href} title={data.business.name} note="Featured last week" />
        </Section>
      ) : null}

      {data.footprint ? (
        <Section>
          <H>Your Footprint</H>
          <P>
            {`${data.footprint.amount} in Counted Spend at ${plural(data.footprint.businesses, 'business', 'businesses')}. `}
            <Link href={data.footprint.url} style={inlineLink}>
              See My Spending
            </Link>
          </P>
        </Section>
      ) : null}

      {data.collective ? (
        <Section>
          <H>{`The Collective in ${data.collective.month}`}</H>
          <P>
            {`Members counted ${data.collective.amount} across ${plural(data.collective.receipts, 'receipt', 'receipts')} at ${plural(data.collective.businesses, 'business', 'businesses')}. `}
            <Link href={data.collective.url} style={inlineLink}>
              See The Collective
            </Link>
          </P>
        </Section>
      ) : null}
    </HabitLayout>
  )
}

/** The sections with something in them. The job skips an Edit under MIN_EDIT_SECTIONS. */
export function editSectionCount(data: WeeklyEditData): number {
  return [
    data.newSince.length > 0,
    data.weekend.length > 0,
    !!data.business,
    !!data.footprint,
    !!data.collective,
  ].filter(Boolean).length
}
export const MIN_EDIT_SECTIONS = 2

// ─── The owner's weekly note ────────────────────────────────────────────────

/** Shop round 2, 2c: the Your Shop part, for a page that sells (lib/notify/ownerShopWeek.ts). */
export interface OwnerShopWeek {
  toShip: number
  /** When the first one is due, as Shop Home says it: "Ship by Tomorrow". */
  firstShip: string | null
  sales: { orders: number; total: string }
  low: { name: string; left: number; href: string }[]
  moreLow: number
  soldOut: { name: string; href: string }[]
  moreSoldOut: number
  ordersHref: string
  lowHref: string
  soldOutHref: string
}

export interface OwnerWeeklyData {
  pageName: string
  /** Last 7 days. Null on a plan without numbers, or when the read failed. */
  stats: { views: number; saves: number } | null
  /** What Needs You shows: answer messages, check receipts, reply to reviews. */
  waiting: { label: string; detail: string; href: string }[]
  /** One Thing Today, as Business Home picks it. */
  oneThing: { label: string; detail: string; href: string }
  /** Null or left out when the page doesn't sell, or the shop had a quiet week. */
  shop?: OwnerShopWeek | null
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

      {data.shop ? <ShopWeekSection shop={data.shop} /> : null}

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

function ShopWeekSection({ shop }: { shop: OwnerShopWeek }) {
  return (
    <>
      {shop.toShip > 0 || shop.sales.orders > 0 ? (
        <Section>
          <H>Your Shop</H>
          {shop.toShip > 0 ? (
            <Item
              href={shop.ordersHref}
              title={`${plural(shop.toShip, 'Order', 'Orders')} to Ship`}
              note={shop.firstShip ?? undefined}
            />
          ) : null}
          {shop.sales.orders > 0 ? (
            <Item title={`${plural(shop.sales.orders, 'Sale', 'Sales')} This Week`} note={shop.sales.total} />
          ) : null}
        </Section>
      ) : null}

      {shop.low.length > 0 ? (
        <Section>
          <H>Running Low</H>
          {shop.low.map((p) => (
            <Item key={p.href} href={p.href} title={p.name} note={p.left === 1 ? '1 left' : `${p.left} left`} />
          ))}
          {shop.moreLow > 0 ? <Item href={shop.lowHref} title={`See ${shop.moreLow} More Running Low`} /> : null}
        </Section>
      ) : null}

      {shop.soldOut.length > 0 ? (
        <Section>
          <H>Sold Out</H>
          <P>Shoppers can&apos;t buy these until you add stock. Restock or archive them.</P>
          {shop.soldOut.map((p) => (
            <Item key={p.href} href={p.href} title={p.name} />
          ))}
          {shop.moreSoldOut > 0 ? <Item href={shop.soldOutHref} title={`See ${shop.moreSoldOut} More Sold Out`} /> : null}
        </Section>
      ) : null}
    </>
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
const paragraph: React.CSSProperties = { color: '#595758', fontSize: '15px', lineHeight: '1.6', margin: '0 0 12px' }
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
const inlineLink: React.CSSProperties = { color: '#8F6600', textDecoration: 'underline' }
