import type { ReactNode } from 'react'
import { Body, Button, Container, Head, Hr, Html, Preview, Section, Text } from '@react-email/components'

// Ticket 365: the habit alert emails (habit plan B4). Ticket 378 brought the
// non-Shop ones to main: a new post from a saved business, A Business Replied.
// The Shop's list, stock and reorder emails stay on staging/shop. Every one is opt-in: the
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

// ─── Your Saturday Plan (ticket 414) ────────────────────────────────────────
// GATE-COMMS: draft copy, for the founder's OK before FEATURE_HABITS goes on.

/** One stop as the email lists it. */
export interface SaturdayEmailStop {
  /** "10:00 AM" */
  time: string
  name: string
  /** "About 12 min drive · 4.1 mi" from the stop before; null on the first. */
  travel: string | null
  /** "Open 10 AM to 4 PM", "Hours Not Listed · Check Before You Go". */
  hours: string
}

/** "Tomorrow: Portrait Coffee", or "Tomorrow: Portrait Coffee and 2 More Stops". */
export function saturdayPlanSubject(firstName: string, stops = 1): string {
  const more = stops - 1
  return more > 0 ? `Tomorrow: ${firstName} and ${more} More ${more === 1 ? 'Stop' : 'Stops'}` : `Tomorrow: ${firstName}`
}

/**
 * Ticket 414: the Friday reminder for a planned Saturday. The day as planned:
 * each stop's time, the travel before it and its hours, then Open My Plan and
 * the route. GATE-COMMS: draft copy for the founder.
 */
export function SaturdayPlanEmail({
  stops,
  planUrl,
  routeUrl,
  footer,
}: {
  stops: readonly SaturdayEmailStop[]
  planUrl: string
  /** Google Maps with every stop, or null when the places have no map points. */
  routeUrl: string | null
  footer: HabitFooter
}) {
  const first = stops[0]
  const heading = first ? `Tomorrow Starts at ${first.time}` : 'Your Saturday Plan'
  const names = stops.map((s) => s.name)
  return (
    <HabitLayout
      preview={`Your Saturday: ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}.`}
      eyebrow="Your Saturday Plan"
      heading={heading}
      buttonLabel="Open My Plan"
      buttonUrl={planUrl}
      footer={footer}
    >
      {stops.map((s, i) => (
        <Section key={`${i}:${s.name}`} style={stopRow}>
          {s.travel && <Text style={travelStyle}>{s.travel}</Text>}
          <Text style={stopLine}>
            <span style={stopTime}>{s.time}</span> {s.name}
          </Text>
          <Text style={stopHours}>{s.hours}</Text>
        </Section>
      ))}
      {routeUrl && (
        <P>
          <a href={routeUrl} style={link}>
            Open Route in Google Maps
          </a>
        </P>
      )}
      <P>Travel times are estimates. This is the only reminder we&apos;ll send for it. Your plan stays private.</P>
    </HabitLayout>
  )
}

const stopRow: React.CSSProperties = { borderLeft: '2px solid #E7E6EB', margin: '0 0 12px', padding: '0 0 0 12px' }
const travelStyle: React.CSSProperties = { color: '#595758', fontSize: '13px', lineHeight: '18px', margin: '0 0 4px' }
const stopLine: React.CSSProperties = { color: '#000000', fontSize: '16px', fontWeight: '600', lineHeight: '22px', margin: 0 }
const stopTime: React.CSSProperties = { color: '#595758', fontWeight: '600', marginRight: '6px' }
const stopHours: React.CSSProperties = { color: '#595758', fontSize: '14px', lineHeight: '20px', margin: '2px 0 0' }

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
