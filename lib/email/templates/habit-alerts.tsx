import type { ReactNode } from 'react'
import { Body, Button, Container, Head, Hr, Html, Preview, Section, Text } from '@react-email/components'

import { DAY_NAMES } from '@/lib/marketplace/savedLists/shared'

// Ticket 365: the habit alert emails (habit plan B4). Every one is opt-in: the
// footer says which switch sent it, links a one-click unsubscribe for just that
// switch, and carries the sender's postal address. The cron passes the real
// links; previews on /admin/email-preview pass samples. Copy needs the
// founder's GATE-COMMS OK before FEATURE_HABITS goes on.

const SITE = 'https://theblacqlist.com'

export interface HabitFooter {
  /** The switch, as the Notifications page names it: "Back in Stock". */
  switchLabel: string
  unsubscribeUrl: string
  manageUrl: string
  postalAddress: string
}

export function HabitLayout({
  preview,
  eyebrow,
  heading,
  buttonLabel,
  buttonUrl,
  footer,
  tinted = false,
  children,
}: {
  preview: string
  eyebrow: string
  heading: string
  buttonLabel: string
  buttonUrl: string
  footer: HabitFooter
  /** A soft ground so white cards stand out (the owner note, Shop round 2). */
  tinted?: boolean
  children: ReactNode
}) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={body}>
        <Container style={container}>
          <Section style={header}>
            <Text style={logoText}>THE BLACQLIST</Text>
          </Section>
          <Section style={tinted ? { ...content, backgroundColor: '#F3F1EC' } : content}>
            <Text style={eyebrowStyle}>{eyebrow}</Text>
            <Text style={headingStyle}>{heading}</Text>
            {children}
            <Button href={buttonUrl} style={button}>
              {buttonLabel}
            </Button>
            <Hr style={divider} />
            <Text style={small}>
              You&apos;re getting this because you turned on {footer.switchLabel} in your notifications.{' '}
              <a href={footer.unsubscribeUrl} style={link}>
                Unsubscribe
              </a>{' '}
              or{' '}
              <a href={footer.manageUrl} style={link}>
                manage your emails
              </a>
              .
            </Text>
          </Section>
          <Section style={footerStyle}>
            <Text style={footerText}>© {new Date().getFullYear()} The BLACQList. All rights reserved.</Text>
            <Text style={footerText}>{footer.postalAddress}</Text>
            <Text style={footerText}>
              <a href={SITE} style={footerLink}>
                theblacqlist.com
              </a>
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  )
}

function P({ children }: { children: ReactNode }) {
  return <Text style={paragraph}>{children}</Text>
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

// ─── New on Your Lists ──────────────────────────────────────────────────────

export const newMatchSubject = (listName: string) => `New on Your List: ${listName}`

export function NewMatchEmail({
  listName,
  newNames,
  total,
  buttonUrl,
  footer,
}: {
  listName: string
  /** Up to 3 of the new items, by name. */
  newNames: string[]
  total: number
  buttonUrl: string
  footer: HabitFooter
}) {
  const more = total - newNames.length
  return (
    <HabitLayout
      preview={`${listName} has ${plural(total, 'new option', 'new options')} since you last looked.`}
      eyebrow="New on Your Lists"
      heading={`${listName} Has ${plural(total, 'New Option', 'New Options')}`}
      buttonLabel="See Your Lists"
      buttonUrl={buttonUrl}
      footer={footer}
    >
      <P>Since you last looked, these match a line on your list:</P>
      {newNames.map((name) => (
        <Text key={name} style={item}>
          {name}
        </Text>
      ))}
      {more > 0 ? <P>{`And ${plural(more, 'more', 'more')}.`}</P> : null}
    </HabitLayout>
  )
}

// ─── Back in Stock ──────────────────────────────────────────────────────────

export const backInStockSubject = (productName: string) => `Back in Stock: ${productName}`

export function BackInStockEmail({
  productName,
  shopName,
  listName,
  buttonUrl,
  footer,
}: {
  productName: string
  shopName: string | null
  listName: string
  buttonUrl: string
  footer: HabitFooter
}) {
  return (
    <HabitLayout
      preview={`${productName} can be bought again in the Shop.`}
      eyebrow="Back in Stock"
      heading={`${productName} Is Back`}
      buttonLabel="See It in the Shop"
      buttonUrl={buttonUrl}
      footer={footer}
    >
      <P>
        {shopName ? `${shopName} has it again. ` : ''}It&apos;s on your list {listName}, and it can be bought in the
        Shop while it lasts.
      </P>
    </HabitLayout>
  )
}

// ─── A New Post ─────────────────────────────────────────────────────────────

export const newPostSubject = (businessName: string) => `${businessName} Posted Something New`

export function NewPostEmail({
  businessName,
  headline,
  postBody,
  buttonUrl,
  footer,
}: {
  businessName: string
  headline: string
  postBody: string | null
  buttonUrl: string
  footer: HabitFooter
}) {
  return (
    <HabitLayout
      preview={`${businessName}: ${headline}`}
      eyebrow={`From ${businessName}`}
      heading={headline}
      buttonLabel="See the Post"
      buttonUrl={buttonUrl}
      footer={footer}
    >
      {postBody ? <P>{postBody}</P> : null}
      <P>You saved {businessName}, so we thought you&apos;d want to see it.</P>
    </HabitLayout>
  )
}

// ─── Reorder Reminder ───────────────────────────────────────────────────────

export const reorderSubject = (listName: string) => `Time to Shop ${listName}`

export function ReorderEmail({
  listName,
  day,
  lines,
  buttonUrl,
  footer,
}: {
  listName: string
  /** 0 = Sunday. */
  day: number
  lines: number
  buttonUrl: string
  footer: HabitFooter
}) {
  const dayName = DAY_NAMES[day] ?? 'today'
  return (
    <HabitLayout
      preview={`Your ${dayName} reminder for ${listName}.`}
      eyebrow="Reorder Reminder"
      heading={`It's ${dayName}: Time to Shop ${listName}`}
      buttonLabel="Shop Your List"
      buttonUrl={buttonUrl}
      footer={footer}
    >
      <P>
        You asked for a reminder on {dayName}s. {listName} has {plural(lines, 'line', 'lines')}, and Shop My List
        finds them in one go.
      </P>
    </HabitLayout>
  )
}

// ─── A Business Replied ─────────────────────────────────────────────────────

export const businessRepliedSubject = (businessName: string) => `${businessName} Replied to Your Message`

export function BusinessRepliedEmail({
  businessName,
  buttonUrl,
  footer,
}: {
  businessName: string
  buttonUrl: string
  footer: HabitFooter
}) {
  // The message itself stays on the site: a chat can hold an address or an
  // order detail, and an inbox is not the place for it.
  return (
    <HabitLayout
      preview={`${businessName} answered you on The BLACQList.`}
      eyebrow="A Business Replied"
      heading={`${businessName} Replied`}
      buttonLabel="Read the Reply"
      buttonUrl={buttonUrl}
      footer={footer}
    >
      <P>{businessName} answered your message. Sign in to read it and reply.</P>
    </HabitLayout>
  )
}

// ─── Styles ─────────────────────────────────────────────────────────────────

const body: React.CSSProperties = {
  backgroundColor: '#F5F5F0',
  fontFamily: "'Helvetica Neue', Helvetica, Arial, sans-serif",
  margin: 0,
  padding: '24px 0',
}
const container: React.CSSProperties = {
  backgroundColor: '#FFFFFF',
  borderRadius: '8px',
  maxWidth: '560px',
  margin: '0 auto',
  overflow: 'hidden',
}
const header: React.CSSProperties = { backgroundColor: '#08080A', padding: '24px 32px' }
const logoText: React.CSSProperties = {
  color: '#C4A065',
  fontSize: '18px',
  fontWeight: '700',
  letterSpacing: '0.12em',
  margin: 0,
}
const content: React.CSSProperties = { padding: '32px 32px 24px' }
const eyebrowStyle: React.CSSProperties = {
  color: '#8F6600',
  fontSize: '11px',
  fontWeight: '700',
  letterSpacing: '0.12em',
  margin: '0 0 8px',
  textTransform: 'uppercase',
}
const headingStyle: React.CSSProperties = {
  color: '#000000',
  fontSize: '22px',
  fontWeight: '700',
  lineHeight: '1.25',
  margin: '0 0 16px',
}
const paragraph: React.CSSProperties = { color: '#595758', fontSize: '15px', lineHeight: '1.6', margin: '0 0 16px' }
const item: React.CSSProperties = {
  color: '#08080A',
  fontSize: '15px',
  fontWeight: '600',
  lineHeight: '1.4',
  margin: '0 0 8px',
  paddingLeft: '12px',
  borderLeft: '3px solid #C4A065',
}
const button: React.CSSProperties = {
  backgroundColor: '#08080A',
  borderRadius: '100px',
  color: '#FFFFFF',
  display: 'inline-block',
  fontSize: '14px',
  fontWeight: '700',
  margin: '8px 0 24px',
  padding: '12px 28px',
  textDecoration: 'none',
}
const divider: React.CSSProperties = { borderColor: '#ECEAE6', margin: '0 0 16px' }
const small: React.CSSProperties = { color: '#9B9B9B', fontSize: '12px', lineHeight: '1.5', margin: 0 }
const link: React.CSSProperties = { color: '#8F6600', textDecoration: 'underline' }
const footerStyle: React.CSSProperties = { backgroundColor: '#F5F5F0', padding: '20px 32px', textAlign: 'center' }
const footerText: React.CSSProperties = { color: '#9B9B9B', fontSize: '12px', margin: '0 0 4px' }
const footerLink: React.CSSProperties = { color: '#9B9B9B', textDecoration: 'underline' }
