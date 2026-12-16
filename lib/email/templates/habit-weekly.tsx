import type { ReactNode } from 'react'
import { Column, Link, Row, Section, Text } from '@react-email/components'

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
      tinted
    >
      {data.stats ? (
        <Card title="The Last 7 Days">
          <Tiles
            tiles={[
              { count: data.stats.views, label: data.stats.views === 1 ? 'Page View' : 'Page Views' },
              { count: data.stats.saves, label: data.stats.saves === 1 ? 'Save' : 'Saves' },
            ]}
          />
        </Card>
      ) : null}

      {data.shop ? <ShopWeekSection shop={data.shop} /> : null}

      {data.waiting.length > 0 ? (
        <Card title="Waiting for You" list>
          {data.waiting.map((w) => (
            <ListRow key={w.label} href={w.href} title={w.label} detail={w.detail} />
          ))}
        </Card>
      ) : null}

      <Section style={darkCard}>
        <Row>
          <Column style={cardPad}>
            <Text style={darkLabel}>One Thing to Try</Text>
            <Text style={darkTitle}>
              <Link href={data.oneThing.href} style={darkTitleLink}>
                {data.oneThing.label}
              </Link>
            </Text>
            <Text style={darkDetail}>{data.oneThing.detail}</Text>
          </Column>
        </Row>
      </Section>
    </HabitLayout>
  )
}

// The owner note's cards (Shop round 2, 2c restyle; founder 2026-12-16: "large
// cards and a modern, not AI looking style"). Tables and inline styles only,
// so they hold up in Gmail and Outlook. Each count and its words share one
// line of text, so the plain-text email still reads "2 Orders to Ship".

function Card({ title, list = false, children }: { title: string; list?: boolean; children: ReactNode }) {
  return (
    <Section style={card}>
      <Row>
        <Column style={list ? cardPadList : cardPad}>
          <Text style={cardTitle}>{title}</Text>
          {children}
        </Column>
      </Row>
    </Section>
  )
}

interface Tile {
  count: number
  label: string
  href?: string
  /** A pill under the label: when the first order is due. */
  pill?: string | null
  /** A quiet line under the label: the week's sales total. */
  note?: string
}

function Tiles({ tiles }: { tiles: Tile[] }) {
  return (
    <Row>
      {tiles.map((t, i) => (
        <Column key={t.label} width={`${Math.floor(100 / tiles.length)}%`} style={i === 0 ? tileFirst : tileNext} valign="top">
          <Text style={tileText}>
            <span style={tileCount}>{t.count}</span>{' '}
            {t.href ? (
              <Link href={t.href} style={tileLabelLink}>
                {t.label}
              </Link>
            ) : (
              <span style={tileLabel}>{t.label}</span>
            )}
          </Text>
          {t.pill ? (
            <Text style={pillWrap}>
              <span style={pillAmber}>{t.pill}</span>
            </Text>
          ) : null}
          {t.note ? <Text style={tileNote}>{t.note}</Text> : null}
        </Column>
      ))}
    </Row>
  )
}

function ListRow({ href, title, detail, pill }: { href: string; title: string; detail?: string; pill?: string }) {
  return (
    <Row style={listRow}>
      <Column style={listCell} valign="middle">
        <Text style={listTitle}>
          <Link href={href} style={listLink}>
            {title}
          </Link>
        </Text>
        {detail ? <Text style={listDetail}>{detail}</Text> : null}
      </Column>
      <Column style={listEnd} align="right" valign="middle">
        {pill ? <span style={pillAmber}>{pill}</span> : <span style={arrow}>&rarr;</span>}
      </Column>
    </Row>
  )
}

function MoreRow({ href, label }: { href: string; label: string }) {
  return (
    <Row style={listRow}>
      <Column style={listCell}>
        <Text style={moreText}>
          <Link href={href} style={moreLink}>
            {label}
          </Link>
        </Text>
      </Column>
    </Row>
  )
}

function ShopWeekSection({ shop }: { shop: OwnerShopWeek }) {
  const tiles: Tile[] = []
  if (shop.toShip > 0) {
    tiles.push({
      count: shop.toShip,
      label: shop.toShip === 1 ? 'Order to Ship' : 'Orders to Ship',
      href: shop.ordersHref,
      pill: shop.firstShip,
    })
  }
  if (shop.sales.orders > 0) {
    tiles.push({
      count: shop.sales.orders,
      label: `${shop.sales.orders === 1 ? 'Sale' : 'Sales'} This Week`,
      note: shop.sales.total,
    })
  }
  return (
    <>
      {tiles.length > 0 ? (
        <Card title="Your Shop">
          <Tiles tiles={tiles} />
        </Card>
      ) : null}

      {shop.low.length > 0 ? (
        <Card title="Running Low" list>
          {shop.low.map((p) => (
            <ListRow key={p.href} href={p.href} title={p.name} pill={p.left === 1 ? '1 left' : `${p.left} left`} />
          ))}
          {shop.moreLow > 0 ? <MoreRow href={shop.lowHref} label={`See ${shop.moreLow} More Running Low`} /> : null}
        </Card>
      ) : null}

      {shop.soldOut.length > 0 ? (
        <Card title="Sold Out" list>
          <Text style={cardIntro}>Shoppers can&apos;t buy these until you add stock. Restock or archive them.</Text>
          {shop.soldOut.map((p) => (
            <ListRow key={p.href} href={p.href} title={p.name} />
          ))}
          {shop.moreSoldOut > 0 ? <MoreRow href={shop.soldOutHref} label={`See ${shop.moreSoldOut} More Sold Out`} /> : null}
        </Card>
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

// The owner note's cards.
const INK = '#08080A'
const MUTED = '#595758'
const HAIRLINE = '#ECE9E2'
const card: React.CSSProperties = {
  backgroundColor: '#FFFFFF',
  border: '1px solid #E4E0D6',
  borderCollapse: 'separate',
  borderRadius: '18px',
  margin: '0 0 14px',
}
const cardPad: React.CSSProperties = { padding: '22px 24px' }
// A list's last row brings its own space below.
const cardPadList: React.CSSProperties = { padding: '22px 24px 8px' }
const cardTitle: React.CSSProperties = { color: INK, fontSize: '17px', fontWeight: '700', letterSpacing: '-0.01em', lineHeight: '1.3', margin: '0 0 6px' }
const cardIntro: React.CSSProperties = { color: MUTED, fontSize: '14px', lineHeight: '1.5', margin: '0 0 6px' }
const tileFirst: React.CSSProperties = { paddingTop: '12px', paddingRight: '12px' }
const tileNext: React.CSSProperties = { paddingTop: '12px', paddingLeft: '16px', borderLeft: `1px solid ${HAIRLINE}` }
const tileText: React.CSSProperties = { margin: 0 }
const tileCount: React.CSSProperties = {
  color: INK,
  display: 'block',
  fontSize: '46px',
  fontWeight: '700',
  letterSpacing: '-0.035em',
  lineHeight: '1',
}
const tileLabel: React.CSSProperties = { color: MUTED, display: 'block', fontSize: '14px', fontWeight: '600', lineHeight: '1.4', marginTop: '8px' }
const tileLabelLink: React.CSSProperties = { ...tileLabel, color: INK, textDecoration: 'underline', textUnderlineOffset: '3px' }
const tileNote: React.CSSProperties = { color: MUTED, fontSize: '14px', lineHeight: '1.4', margin: '4px 0 0' }
const pillWrap: React.CSSProperties = { margin: '10px 0 0', lineHeight: '1' }
const pillAmber: React.CSSProperties = {
  backgroundColor: '#FCEFD2',
  borderRadius: '999px',
  color: '#7A5200',
  display: 'inline-block',
  fontSize: '12px',
  fontWeight: '700',
  lineHeight: '1',
  padding: '6px 10px',
  whiteSpace: 'nowrap',
}
const listRow: React.CSSProperties = { borderTop: `1px solid ${HAIRLINE}` }
const listCell: React.CSSProperties = { padding: '14px 0' }
const listEnd: React.CSSProperties = { padding: '14px 0 14px 12px', width: '1%', whiteSpace: 'nowrap' }
const listTitle: React.CSSProperties = { color: INK, fontSize: '15px', fontWeight: '600', lineHeight: '1.35', margin: 0 }
const listLink: React.CSSProperties = { color: INK, textDecoration: 'none' }
const listDetail: React.CSSProperties = { color: MUTED, fontSize: '14px', lineHeight: '1.45', margin: '3px 0 0' }
const arrow: React.CSSProperties = { color: '#B3AEA4', fontSize: '18px', lineHeight: '1' }
const moreText: React.CSSProperties = { fontSize: '14px', fontWeight: '700', margin: 0 }
const moreLink: React.CSSProperties = { color: '#8F6600', textDecoration: 'none' }
const darkCard: React.CSSProperties = { ...card, backgroundColor: INK, border: `1px solid ${INK}` }
const darkLabel: React.CSSProperties = { color: '#C4A065', fontSize: '13px', fontWeight: '700', margin: '0 0 10px' }
const darkTitle: React.CSSProperties = { fontSize: '22px', fontWeight: '700', letterSpacing: '-0.015em', lineHeight: '1.25', margin: '0 0 8px' }
const darkTitleLink: React.CSSProperties = { color: '#FFFFFF', textDecoration: 'none' }
const darkDetail: React.CSSProperties = { color: '#C9C5BC', fontSize: '14px', lineHeight: '1.55', margin: 0 }
