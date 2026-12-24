import type { ReactNode } from 'react'
import { Body, Button, Container, Head, Html, Img, Preview } from '@react-email/components'

import { IMPORT_UPDATE } from '@/lib/legal/policyUpdate'

/**
 * The notice for the dated update (ticket 475): the fuller website import, plus
 * clearer wording on receipts, posts, AI and bans. It goes out at least 14 days
 * before the update takes effect, so it speaks about what will change, and says
 * plainly which two corrections already apply.
 * A service message, not marketing: every confirmed account gets it and it
 * carries no promotion, no photo, no social links and no tracking tags.
 *
 * Ticket 490 moved it to the new email look: square colour bands, our logo, Jost
 * for headings and Inter for the rest. Every word stays visible in the email.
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

/**
 * The fonts come from our own site, not from Google, so opening a privacy notice
 * tells no other company. Apps that ignore web fonts use the backups in the
 * stacks below; `mso-font-alt` keeps Outlook from falling back to Times.
 */
const headCss = (siteUrl: string) => `
@font-face{font-family:'Jost';font-style:normal;font-weight:300 500;mso-font-alt:'Arial';src:url(${siteUrl}/fonts/email/jost-latin-wght.woff2) format('woff2')}
@font-face{font-family:'Inter';font-style:normal;font-weight:400 600;mso-font-alt:'Arial';src:url(${siteUrl}/fonts/email/inter-latin-wght.woff2) format('woff2')}
:root{color-scheme:light;supported-color-schemes:light}
@media (max-width:599px){.wrap{width:100%!important}.pad{padding-left:24px!important;padding-right:24px!important}.btn{max-width:100%!important}}
`

function Band({ background, padding, children }: { background: string; padding: string; children: ReactNode }) {
  return (
    <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} border={0}>
      <tbody>
        <tr>
          <td className="pad" style={{ backgroundColor: background, padding }}>
            {children}
          </td>
        </tr>
      </tbody>
    </table>
  )
}

function Item({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h3 style={itemTitle}>{title}</h3>
      <p style={itemText}>{children}</p>
    </>
  )
}

export function ImportPolicyNoticeEmail({
  siteUrl = 'https://theblacqlist.com',
}: ImportPolicyNoticeEmailProps) {
  const dateLabel = IMPORT_UPDATE.effectiveOnLabel
  // Non-breaking spaces keep the date on one line at phone widths.
  const effective = dateLabel.replaceAll(' ', '\u00a0')

  return (
    <Html lang="en">
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
        <title>{importPolicyNoticeSubject()}</title>
        <style dangerouslySetInnerHTML={{ __html: headCss(siteUrl) }} />
      </Head>
      <Preview>{`What will change on ${dateLabel}. You don't need to do anything.`}</Preview>
      <Body style={body}>
        <Container className="wrap" width="600" style={container}>
          <Band background={INK} padding="24px 40px 44px">
            <Img
              src={`${siteUrl}/brand/blacqlist-lockup-email.png`}
              alt="The BLACQList"
              width="184"
              height="64"
              style={logo}
            />
            <p style={eyebrow}>Policy Update</p>
            <h1 style={title}>
              Our Privacy Policy and Terms <span style={{ color: GOLD, whiteSpace: 'nowrap' }}>Are Changing</span>
            </h1>
            <p style={opening}>
              On {effective}, we&rsquo;re updating our Privacy Policy and Terms of Service. Some of
              this is new, and some of it is a clearer explanation of what we already do. Here&rsquo;s
              what to know.
            </p>
          </Band>

          <Band background={WHITE} padding="40px 40px 16px">
            <h2 style={sectionTitle}>For Everyone</h2>
            <Item title="Your Receipts">
              While a receipt waits for review, the business you bought from can see the photo, the
              amount, the date, and your first name and last initial. The updated Terms say owners may
              use that only to check the purchase. Cover anything on the receipt you don&rsquo;t want
              them to see, like a card number.
            </Item>
            <Item title="What You Post, and What You Send Us">
              Reviews, photos and posts are public, and our license to show them stays the same.
              Receipts and claim documents are private. The updated Terms say we don&rsquo;t publish
              them, and our permission to use them ends when we delete them.
            </Item>
            <Item title="AI">
              The updated policy says what Anthropic, the company that makes the Claude AI model, does
              with what we send it. Anthropic&rsquo;s terms say it may not train its AI models on what
              we send, and Anthropic says it normally deletes it within 30 days.
            </Item>
            <Item title="Paid Plans">
              The updated Terms say plainly that a ban ends any paid plan, with no refund. They also
              say every plan costs the same for every business, whoever owns it.
            </Item>
          </Band>

          <Band background={LIGHT} padding="40px 40px 16px">
            <h2 style={sectionTitle}>For Business Owners</h2>
            <Item title="We’ll Read More of the Site">
              Today we read the one public page an owner gives us. From {effective}, we&rsquo;ll also
              read up to four more public pages on the same site, and the public product list if
              it&rsquo;s a Shopify store.
            </Item>
            <Item title="When We’ll Read It">
              When the owner asks, and when they open their page editor or page setup while their page
              has a website but no services yet.
            </Item>
            <Item title="AI Will Help Suggest Details">
              We&rsquo;ll send words from those pages, and product names from a Shopify store, to
              Anthropic so its AI can suggest things like services, hours, and answers to common
              questions. First we take out anything that looks like an email address, phone number, or
              street address, along with the owner&rsquo;s name. Our filter can miss things.
            </Item>
            <Item title="We’ll Keep Some Finds for Later">
              If we find something an owner&rsquo;s plan can&rsquo;t show yet, like extra photos,
              we&rsquo;ll keep it with their page so they can add it after they upgrade. They can
              remove it anytime.
            </Item>
            <Item title="What Stays the Same">
              Nothing goes on a page until the owner picks it, and we don&rsquo;t keep a copy of the
              web pages.
            </Item>
          </Band>

          <Band background={WHITE} padding="24px 40px 16px">
            <div style={amberLine}>
              <h2 style={{ ...sectionTitle, margin: '0 0 8px' }}>Two Corrections That Already Apply</h2>
              <p style={itemText}>
                Our Privacy Policy had two lines that weren&rsquo;t right, and we&rsquo;ve fixed them.
              </p>
            </div>
            <Item title="Your Activity">
              It said we store how you use the site in anonymized form. If you&rsquo;re signed in, the
              pages you view and save, and your taps on buttons like Call, are linked to your account.
              If you delete your account, we remove that connection.
            </Item>
            <Item title="Community Totals">
              It said public totals can&rsquo;t be traced back to anyone. We never show who added a
              receipt or its amount, but someone who compares totals could sometimes work out the
              amount of a single receipt.
            </Item>
          </Band>

          <Band background={LIGHT} padding="40px 40px 32px">
            <Button className="btn" href={`${siteUrl}/privacy/upcoming`} style={button}>
              Read the Updated Privacy Policy
            </Button>
            <div style={buttonGap}>&nbsp;</div>
            <Button className="btn" href={`${siteUrl}/terms/upcoming`} style={button}>
              Read the Updated Terms of Service
            </Button>
            <p style={{ ...closing, margin: '28px 0 16px' }}>
              Apart from those two corrections, the current versions apply until {effective}.
            </p>
            <p style={closing}>
              You don&rsquo;t need to do anything. If you keep using The BLACQList from {effective},
              the updated versions apply. If you don&rsquo;t agree with them, you can delete your
              account in your account settings at any time.
            </p>
            <p style={closing}>
              Questions? Email us at{' '}
              <a href="mailto:privacy@theblacqlist.com" style={link}>
                privacy@theblacqlist.com
              </a>
              .
            </p>
            <div style={footer}>
              <p style={footerText}>
                You&rsquo;re getting this because you have an account on The BLACQList. We send
                policy notices like this one to every account.
              </p>
              <p style={footerText}>
                BLACQList, LLC · 3133 Maple Dr NE, Ste 240 #1130 · Atlanta, GA 30305
              </p>
              <p style={footerText}>
                <a href={siteUrl} style={{ color: GRAY, textDecoration: 'underline' }}>
                  theblacqlist.com
                </a>
              </p>
            </div>
          </Band>
        </Container>
      </Body>
    </Html>
  )
}

const INK = '#08080A'
const WHITE = '#FFFFFF'
const LIGHT = '#F4F4F7'
const GRAY = '#595758'
const GOLD = '#C4A065'
const AMBER = '#8F6600'

const JOST = "Jost, 'Century Gothic', Futura, Arial, sans-serif"
const INTER = 'Inter, Helvetica, Arial, sans-serif'

const body: React.CSSProperties = {
  backgroundColor: '#E9E7E2',
  fontFamily: INTER,
  margin: 0,
  padding: 0,
}

const container: React.CSSProperties = {
  margin: '0 auto',
  // Outlook on Windows ignores max-width, so the fixed width comes first.
  maxWidth: '100%',
  width: '600px',
}

const logo: React.CSSProperties = {
  color: WHITE,
  fontFamily: JOST,
  fontSize: '22px',
  fontWeight: 500,
  margin: '0 auto 28px',
}

const eyebrow: React.CSSProperties = {
  color: GOLD,
  fontFamily: INTER,
  fontSize: '13px',
  fontWeight: 600,
  letterSpacing: '0.08em',
  lineHeight: '18px',
  margin: '0 0 10px',
  textTransform: 'uppercase',
}

const title: React.CSSProperties = {
  color: WHITE,
  fontFamily: JOST,
  fontSize: '32px',
  fontWeight: 500,
  letterSpacing: '0.02em',
  lineHeight: '38px',
  margin: '0 0 16px',
}

const paragraph: React.CSSProperties = {
  color: GRAY,
  fontFamily: INTER,
  fontSize: '16px',
  fontWeight: 400,
  lineHeight: '25px',
  margin: 0,
}

const opening: React.CSSProperties = { ...paragraph, color: '#DAD8D3' }

const sectionTitle: React.CSSProperties = {
  color: INK,
  fontFamily: JOST,
  fontSize: '26px',
  fontWeight: 500,
  letterSpacing: '0.02em',
  lineHeight: '32px',
  margin: '0 0 20px',
}

const itemTitle: React.CSSProperties = {
  color: INK,
  fontFamily: INTER,
  fontSize: '18px',
  fontWeight: 600,
  lineHeight: '26px',
  margin: '0 0 4px',
}

const itemText: React.CSSProperties = { ...paragraph, margin: '0 0 24px' }

const closing: React.CSSProperties = { ...paragraph, margin: '0 0 16px' }

const amberLine: React.CSSProperties = {
  borderTop: `2px solid ${AMBER}`,
  paddingTop: '20px',
}

const button: React.CSSProperties = {
  backgroundColor: AMBER,
  borderRadius: '999px',
  boxSizing: 'border-box',
  color: WHITE,
  display: 'inline-block',
  fontFamily: INTER,
  fontSize: '16px',
  fontWeight: 600,
  lineHeight: '20px',
  maxWidth: '340px',
  padding: '15px 20px',
  textAlign: 'center',
  textDecoration: 'none',
  width: '100%',
}

const buttonGap: React.CSSProperties = { fontSize: '12px', height: '12px', lineHeight: '12px' }

const link: React.CSSProperties = { color: AMBER, textDecoration: 'underline' }

const footer: React.CSSProperties = {
  borderTop: '1px solid #DDD8D2',
  marginTop: '32px',
  paddingTop: '24px',
}

const footerText: React.CSSProperties = {
  ...paragraph,
  fontSize: '13px',
  lineHeight: '20px',
  margin: '0 0 8px',
}
