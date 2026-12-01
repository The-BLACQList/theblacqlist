import type { ReactNode } from 'react'
import { Body, Button, Container, Head, Html, Preview, Section, Text } from '@react-email/components'

// Ticket 303. The frame the three account standing emails share (restricted,
// banned, back in good standing). Same look as claim-rejected.tsx.

export function AccountStandingLayout({
  preview,
  eyebrow,
  heading,
  guidelinesUrl,
  siteUrl,
  children,
}: {
  preview: string
  eyebrow: string
  heading: string
  guidelinesUrl: string
  siteUrl: string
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

          <Section style={content}>
            <Text style={eyebrowStyle}>{eyebrow}</Text>
            <Text style={headingStyle}>{heading}</Text>
            {children}
            <Button href={guidelinesUrl} style={button}>
              Read the Community Guidelines
            </Button>
          </Section>

          <Section style={footer}>
            <Text style={footerText}>© {new Date().getFullYear()} The BLACQList. All rights reserved.</Text>
            <Text style={footerText}>
              <a href={siteUrl} style={footerLink}>
                theblacqlist.com
              </a>
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  )
}

export function StandingParagraph({ children }: { children: ReactNode }) {
  return <Text style={paragraph}>{children}</Text>
}

export function StandingBox({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Section style={box}>
      <Text style={boxLabel}>{label}</Text>
      <Text style={boxText}>{children}</Text>
    </Section>
  )
}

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

const header: React.CSSProperties = {
  backgroundColor: '#08080A',
  padding: '24px 32px',
}

const logoText: React.CSSProperties = {
  color: '#C4A065',
  fontSize: '18px',
  fontWeight: '700',
  letterSpacing: '0.12em',
  margin: 0,
}

const content: React.CSSProperties = {
  padding: '32px 32px 24px',
}

const eyebrowStyle: React.CSSProperties = {
  color: '#595758',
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

const paragraph: React.CSSProperties = {
  color: '#595758',
  fontSize: '15px',
  lineHeight: '1.6',
  margin: '0 0 16px',
}

const box: React.CSSProperties = {
  backgroundColor: '#F5F5F0',
  borderLeft: '3px solid #ECEAE6',
  borderRadius: '4px',
  margin: '0 0 20px',
  padding: '14px 16px',
}

const boxLabel: React.CSSProperties = {
  color: '#9B9B9B',
  fontSize: '11px',
  fontWeight: '700',
  letterSpacing: '0.08em',
  margin: '0 0 6px',
  textTransform: 'uppercase',
}

const boxText: React.CSSProperties = {
  color: '#595758',
  fontSize: '14px',
  lineHeight: '1.5',
  margin: 0,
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

const footer: React.CSSProperties = {
  backgroundColor: '#F5F5F0',
  padding: '20px 32px',
  textAlign: 'center',
}

const footerText: React.CSSProperties = {
  color: '#9B9B9B',
  fontSize: '12px',
  margin: '0 0 4px',
}

const footerLink: React.CSSProperties = {
  color: '#9B9B9B',
  textDecoration: 'underline',
}
