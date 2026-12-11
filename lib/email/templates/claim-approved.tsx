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
import { OWNER_CAN_POST_JOB_LINE, OWNER_MANAGES_LINE } from '@/lib/listings/ownerLine'

interface ClaimApprovedEmailProps {
  listingName: string
  siteUrl?: string
  /** Jobs is open at send time; adds the post-a-job line and button (ticket 158). */
  postJobOpen?: boolean
  /** The page's id when it is already live (ticket 359): adds Share Your Page. */
  shareListingId?: string | null
}

export function ClaimApprovedEmail({
  listingName,
  siteUrl = 'https://theblacqlist.com',
  postJobOpen = false,
  shareListingId = null,
}: ClaimApprovedEmailProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>Your claim for {listingName} has been approved. Welcome to your dashboard.</Preview>
      <Body style={body}>
        <Container style={container}>
          {/* Header */}
          <Section style={header}>
            <Text style={logoText}>THE BLACQLIST</Text>
          </Section>

          {/* Content */}
          <Section style={content}>
            <Text style={eyebrow}>Claim Approved</Text>
            <Text style={heading}>Your claim for {listingName} is approved.</Text>
            <Text style={paragraph}>
              <strong>{OWNER_MANAGES_LINE}</strong>
              {postJobOpen && ` ${OWNER_CAN_POST_JOB_LINE}`}
            </Text>
            <Text style={paragraph}>
              Congratulations. You now have owner access to your page on The BLACQList. You can update
              your business details, add photos, manage your services, and respond to community
              reviews.
            </Text>
            <Text style={paragraph}>
              Your trust tier has been updated to <strong>Claimed</strong>. To earn the{' '}
              <strong>Verified</strong> mark, visit your dashboard to complete verification.
            </Text>
            {shareListingId && (
              <Text style={paragraph}>
                Let your people know where to find you. Share a post that says &ldquo;Check out my
                business on The BLACQList&rdquo;, ready for your story or feed.
              </Text>
            )}

            <Button href={`${siteUrl}/dashboard`} style={button}>
              Go to Your Dashboard
            </Button>
            {shareListingId && (
              <>
                {' '}
                <Button
                  href={`${siteUrl}/dashboard?share=${encodeURIComponent(shareListingId)}`}
                  style={secondaryButton}
                >
                  Share Your Page
                </Button>
              </>
            )}
            {postJobOpen && (
              <>
                {' '}
                <Button href={`${siteUrl}/add-job`} style={secondaryButton}>
                  Post a Job
                </Button>
              </>
            )}

            <Hr style={divider} />

            <Text style={paragraph}>
              Questions about managing your page?{' '}
              <a href={`mailto:support@theblacqlist.com`} style={link}>
                We&apos;re here to help.
              </a>
            </Text>
          </Section>

          {/* Footer */}
          <Section style={footer}>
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

const paragraph: React.CSSProperties = {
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

const secondaryButton: React.CSSProperties = {
  backgroundColor: '#FFFFFF',
  border: '2px solid #8F6600',
  borderRadius: '100px',
  color: '#8F6600',
  display: 'inline-block',
  fontSize: '14px',
  fontWeight: '700',
  margin: '0 0 24px',
  padding: '10px 26px',
  textDecoration: 'none',
}

const divider: React.CSSProperties = {
  borderColor: '#ECEAE6',
  margin: '0 0 24px',
}

const link: React.CSSProperties = {
  color: '#8F6600',
  textDecoration: 'underline',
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
