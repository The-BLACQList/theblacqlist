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

import { IMPORT_UPDATE } from '@/lib/legal/policyUpdate'

/**
 * The notice for the dated update (ticket 475): the fuller website import, plus
 * clearer wording on receipts, posts, AI and bans. It goes out at least 14 days
 * before the update takes effect, so it speaks about what will change, and says
 * plainly which two corrections already apply.
 * A service message, not marketing: every confirmed account gets it and it
 * carries no promotion.
 *
 * [Needs professional review] GATE-COMMS: the founder approves this copy before
 * any send.
 *
 * The date comes from lib/legal/policyUpdate.ts so the email and the pages can
 * never disagree.
 */

interface ImportPolicyNoticeEmailProps {
  siteUrl?: string
}

export function importPolicyNoticeSubject(): string {
  return `Our Privacy Policy and Terms Are Changing on ${IMPORT_UPDATE.effectiveOnLabel}`
}

export function ImportPolicyNoticeEmail({
  siteUrl = 'https://theblacqlist.com',
}: ImportPolicyNoticeEmailProps) {
  const effective = IMPORT_UPDATE.effectiveOnLabel

  return (
    <Html lang="en">
      <Head />
      <Preview>{`What will change on ${effective}. You don't need to do anything.`}</Preview>
      <Body style={body}>
        <Container style={container}>
          <Section style={header}>
            <Text style={logoText}>THE BLACQLIST</Text>
          </Section>

          <Section style={content}>
            <Text style={eyebrow}>Policy Update</Text>
            <Text style={heading}>Our Privacy Policy and Terms Are Changing</Text>

            <Text style={paragraph}>
              On {effective}, we&rsquo;re updating our Privacy Policy and Terms of Service. Some of
              this is new, and some of it explains what we already do more clearly. Here&rsquo;s
              what to know.
            </Text>

            <Text style={subheading}>For Everyone</Text>
            <Text style={item}>
              <strong style={itemTitle}>Your receipts.</strong> While a receipt waits for review, the
              business you bought from can see the photo, the amount, the date, and your first name
              and last initial. The updated Terms say owners may use that only to check the purchase.
              Cover anything on the receipt you don&rsquo;t want them to see, like a card number.
            </Text>
            <Text style={item}>
              <strong style={itemTitle}>What you post, and what you send us.</strong> Reviews, photos
              and posts are public, and our license to show them stays the same. Receipts and claim
              documents are private. The updated Terms say we don&rsquo;t publish them, and our
              permission to use them ends when we delete them.
            </Text>
            <Text style={item}>
              <strong style={itemTitle}>AI.</strong> The updated policy says what Anthropic, the
              company that makes the Claude AI model, does with what we send it. Its terms say it may
              not train its AI models on it, and it says it normally deletes it within 30 days.
            </Text>
            <Text style={item}>
              <strong style={itemTitle}>Paid plans.</strong> The updated Terms say plainly that a ban
              ends any paid plan, with no refund. They also say every plan costs the same for every
              business, whoever owns it.
            </Text>

            <Text style={subheading}>For Business Owners</Text>
            <Text style={item}>
              <strong style={itemTitle}>We&rsquo;ll read more of the site.</strong> Today we read
              the one public page an owner gives us. From {effective}, we&rsquo;ll also read up to
              four more public pages on the same site, and the public product list if it&rsquo;s a
              Shopify store.
            </Text>
            <Text style={item}>
              <strong style={itemTitle}>When we&rsquo;ll read it.</strong> When the owner asks, and
              when they open their page editor or page setup while their page has a website but no
              services yet.
            </Text>
            <Text style={item}>
              <strong style={itemTitle}>AI will help suggest details.</strong> We&rsquo;ll send
              words from those pages, and product names from a Shopify store, to Anthropic so its AI
              can suggest things like services, hours, and answers to common questions. First we take out anything that looks like an email
              address, phone number, or street address, along with the owner&rsquo;s name. Our filter
              can miss things.
            </Text>
            <Text style={item}>
              <strong style={itemTitle}>We&rsquo;ll keep some finds for later.</strong> If we find
              something an owner&rsquo;s plan can&rsquo;t show yet, like extra photos, we&rsquo;ll
              keep it with their page so they can add it after they upgrade. They can remove it
              anytime.
            </Text>
            <Text style={item}>
              <strong style={itemTitle}>What stays the same.</strong> Nothing goes on a page until
              the owner picks it, and we don&rsquo;t keep a copy of the web pages.
            </Text>

            <Text style={subheading}>Two Corrections That Already Apply</Text>
            <Text style={paragraph}>
              Our Privacy Policy had two lines that weren&rsquo;t right, and we&rsquo;ve fixed them.
            </Text>
            <Text style={item}>
              <strong style={itemTitle}>Your activity.</strong> It said we store how you use the site
              in anonymized form. If you&rsquo;re signed in, the pages you view and save, and your
              taps on buttons like Call, are linked to your account. If you delete your account, we
              remove that link.
            </Text>
            <Text style={item}>
              <strong style={itemTitle}>Community totals.</strong> It said public totals can&rsquo;t
              be traced back to anyone. We never show who added a receipt or its amount, but someone
              who compares totals could sometimes work out the amount of a single receipt.
            </Text>

            <Button href={`${siteUrl}/privacy/upcoming`} style={button}>
              Read the Updated Privacy Policy
            </Button>

            <Text style={paragraph}>
              You can also read the updated{' '}
              <a href={`${siteUrl}/terms/upcoming`} style={inlineLink}>
                Terms of Service
              </a>
              . Apart from those two corrections, the current versions apply until {effective}.
            </Text>

            <Hr style={divider} />

            <Text style={paragraph}>
              You don&rsquo;t need to do anything. If you keep using The BLACQList from {effective},
              the updated versions apply. If you don&rsquo;t agree with them, you can delete your
              account in your account settings at any time.
            </Text>
            <Text style={paragraph}>
              Questions? Email us at{' '}
              <a href="mailto:privacy@theblacqlist.com" style={inlineLink}>
                privacy@theblacqlist.com
              </a>
              .
            </Text>
          </Section>

          <Section style={footer}>
            <Text style={footerText}>
              You&rsquo;re getting this because you have an account on The BLACQList. We send
              policy notices like this one to every account.
            </Text>
            <Text style={footerText}>
              BLACQList, LLC · 3133 Maple Dr NE, Ste 240 #1130 · Atlanta, GA 30305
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
  color: '#8F6600',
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

const subheading: React.CSSProperties = {
  color: '#08080A',
  fontSize: '16px',
  fontWeight: '700',
  lineHeight: '1.4',
  margin: '24px 0 10px',
}

const paragraph: React.CSSProperties = {
  color: '#595758',
  fontSize: '15px',
  lineHeight: '1.6',
  margin: '0 0 16px',
}

const item: React.CSSProperties = {
  color: '#595758',
  fontSize: '15px',
  lineHeight: '1.6',
  margin: '0 0 14px',
}

const itemTitle: React.CSSProperties = {
  color: '#08080A',
}

const button: React.CSSProperties = {
  backgroundColor: '#8F6600',
  borderRadius: '100px',
  color: '#FFFFFF',
  display: 'inline-block',
  fontSize: '14px',
  fontWeight: '700',
  margin: '8px 0 16px',
  padding: '12px 28px',
  textDecoration: 'none',
}

const inlineLink: React.CSSProperties = {
  color: '#8F6600',
  textDecoration: 'underline',
}

const divider: React.CSSProperties = {
  borderColor: '#ECEAE6',
  margin: '8px 0 24px',
}

const footer: React.CSSProperties = {
  backgroundColor: '#F5F5F0',
  padding: '20px 32px',
  textAlign: 'center',
}

const footerText: React.CSSProperties = {
  color: '#9B9B9B',
  fontSize: '12px',
  lineHeight: '1.6',
  margin: '0 0 6px',
}

const footerLink: React.CSSProperties = {
  color: '#9B9B9B',
  textDecoration: 'underline',
}
