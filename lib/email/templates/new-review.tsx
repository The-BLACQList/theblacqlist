import type { ReactNode } from 'react'
import {
  Body,
  Button,
  Container,
  Head,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from '@react-email/components'
import {
  REPLY_TO_REVIEWS_LINE,
  REPLY_WITH_STARTER_LINE,
  ratingLine,
  starLine,
} from '@/lib/email/newReviewCopy'

interface NewReviewEmailProps {
  listingName: string
  /** First name and last initial only, e.g. "Jasmine R.". Never an email. */
  reviewer: string
  rating: number
  /** Already capped by reviewExcerpt(). */
  title: string | null
  excerpt: string | null
  /** Full URL of the review on the public page. */
  reviewUrl: string
  /** Starter and up can reply (canAccess(tier, 'review_response')). */
  canReply: boolean
  /** Full URL of the upgrade page for this listing, shown to Free owners. */
  upgradeUrl: string
  siteUrl?: string
}

/**
 * Sent to a page owner when a review on their page goes live (ticket 377).
 * Founder D3 2026-12-16: always on for every owner, no switch.
 */
export function NewReviewEmail({
  listingName,
  reviewer,
  rating,
  title,
  excerpt,
  reviewUrl,
  canReply,
  upgradeUrl,
  siteUrl = 'https://theblacqlist.com',
}: NewReviewEmailProps) {
  const line = ratingLine(reviewer, rating)
  return (
    <ReviewEmailFrame
      listingName={listingName}
      preview={`${listingName} has a new review. ${line}`}
      eyebrowText="A New Review"
      headingText={`${listingName} Has a New Review`}
      quotedTitle={title}
      quoted={excerpt}
      readLabel="Read the Review"
      readUrl={reviewUrl}
      replyLine={canReply ? REPLY_TO_REVIEWS_LINE : null}
      upgradeUrl={upgradeUrl}
      siteUrl={siteUrl}
    >
      {/* The line below says the rating in words; the stars are for the eye. */}
      <Text style={stars} aria-hidden="true">
        {starLine(rating)}
      </Text>
      <Text style={paragraph}>{line}</Text>
    </ReviewEmailFrame>
  )
}

/**
 * The email a page owner gets about a review: a new one (377), or an update to
 * one they already have (478, review-update.tsx).
 */
export function ReviewEmailFrame({
  listingName,
  preview,
  eyebrowText,
  headingText,
  children,
  quotedTitle = null,
  quoted,
  readLabel,
  readUrl,
  replyLine,
  upgradeUrl,
  siteUrl,
}: {
  listingName: string
  preview: string
  eyebrowText: string
  headingText: string
  children: ReactNode
  quotedTitle?: string | null
  quoted: string | null
  readLabel: string
  readUrl: string
  /** Null for a Free owner, who sees that replying comes with Starter. */
  replyLine: string | null
  upgradeUrl: string
  siteUrl: string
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
            <Text style={eyebrow}>{eyebrowText}</Text>
            <Text style={heading}>{headingText}</Text>
            {children}

            {quotedTitle || quoted ? (
              <Section style={quote}>
                {quotedTitle ? <Text style={quoteTitle}>{quotedTitle}</Text> : null}
                {quoted ? <Text style={quoteText}>&ldquo;{quoted}&rdquo;</Text> : null}
              </Section>
            ) : null}

            <Button href={readUrl} style={button}>
              {readLabel}
            </Button>

            <Hr style={divider} />

            {replyLine ? (
              <Text style={paragraph}>{replyLine}</Text>
            ) : (
              <Text style={paragraph}>
                {REPLY_WITH_STARTER_LINE}{' '}
                <a href={upgradeUrl} style={inlineLink}>
                  See Starter
                </a>
              </Text>
            )}
          </Section>

          <Section style={footer}>
            <Text style={footerText}>
              You get this email because you manage {listingName} on The BLACQList.
            </Text>
            <Text style={footerText}>
              © {new Date().getFullYear()} The BLACQList. All rights reserved.
            </Text>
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

const eyebrow: React.CSSProperties = {
  color: '#22C55E',
  fontSize: '11px',
  fontWeight: '700',
  letterSpacing: '0.12em',
  margin: '0 0 8px',
  textTransform: 'uppercase',
}

const heading: React.CSSProperties = {
  color: '#000000',
  fontSize: '22px',
  fontWeight: '700',
  lineHeight: '1.25',
  margin: '0 0 16px',
}

export const paragraph: React.CSSProperties = {
  color: '#595758',
  fontSize: '15px',
  lineHeight: '1.6',
  margin: '0 0 16px',
}

const button: React.CSSProperties = {
  backgroundColor: '#8F6600',
  borderRadius: '100px',
  color: '#FFFFFF',
  display: 'inline-block',
  fontSize: '14px',
  fontWeight: '700',
  margin: '8px 0 24px',
  padding: '12px 28px',
  textDecoration: 'none',
}

const divider: React.CSSProperties = {
  borderColor: '#ECEAE6',
  margin: '0 0 24px',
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

const stars: React.CSSProperties = {
  color: '#C4A065',
  fontSize: '22px',
  letterSpacing: '0.08em',
  lineHeight: '1',
  margin: '0 0 8px',
}

const quote: React.CSSProperties = {
  borderLeft: '3px solid #C4A065',
  margin: '0 0 16px',
  padding: '4px 0 4px 16px',
}

const quoteTitle: React.CSSProperties = {
  color: '#000000',
  fontSize: '15px',
  fontWeight: '700',
  lineHeight: '1.5',
  margin: '0 0 4px',
}

const quoteText: React.CSSProperties = {
  color: '#595758',
  fontSize: '15px',
  fontStyle: 'italic',
  lineHeight: '1.6',
  margin: 0,
}

const inlineLink: React.CSSProperties = {
  color: '#8F6600',
  fontWeight: '700',
  textDecoration: 'underline',
}
