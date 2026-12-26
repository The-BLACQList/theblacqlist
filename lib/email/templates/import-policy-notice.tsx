import type { ReactNode } from 'react'
import { Body, Button, Container, Head, Html, Img, Preview } from '@react-email/components'

import { IMPORT_UPDATE } from '@/lib/legal/policyUpdate'

/**
 * The notice for the dated update (ticket 475): the fuller website import, plus
 * clearer wording on receipts, posts, AI and bans. It goes out at least 14 days
 * before the update takes effect, so it speaks about what will change, and says
 * plainly which corrections already apply.
 * A service message, not marketing: every confirmed account gets it and it
 * carries no promotion, no photo, no social links and no tracking tags.
 *
 * Ticket 490 moved it to the new email look: square colour bands, our logo, Jost
 * for headings and Inter for the rest. Every word stays visible in the email.
 * The words are the founder's (2026-12-24), with the changes that ticket 490 lists
 * so each line matches the policies (ticket 491) on the day it goes out.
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
  return 'Important Updates to The BLACQList’s Privacy Policy and Terms of Service'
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

/** One topic: its title, then a paragraph for each entry. */
function Item({ title, text }: { title: string; text: string[] }) {
  return (
    <>
      <h3 style={itemTitle}>{title}</h3>
      {text.map((words, i) => (
        <p key={words} style={i === text.length - 1 ? itemText : itemTextMore}>
          {words}
        </p>
      ))}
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
      <Preview>{`Learn what’s changing on ${dateLabel}, and how these updates affect your account.`}</Preview>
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
              Updates to Our{' '}
              <span style={{ color: GOLD }}>
                {'Privacy\u00a0Policy and Terms\u00a0of\u00a0Service'}
              </span>
            </h1>
            <p style={{ ...opening, margin: '0 0 14px' }}>
              {`Effective ${effective}, we’re updating The BLACQList’s `}
              <a href={`${siteUrl}/privacy/upcoming`} style={openingLink}>
                Privacy Policy
              </a>
              {' and '}
              <a href={`${siteUrl}/terms/upcoming`} style={openingLink}>
                Terms of Service
              </a>
              .
            </p>
            <p style={{ ...opening, margin: '0 0 14px' }}>
              These updates introduce new features, clarify how we handle your information, and
              provide greater transparency about how the platform operates. We’ve also corrected some
              statements in our existing Privacy Policy and added details that were missing, which we
              explain below.
            </p>
            <p style={opening}>
              We encourage you to review both documents in full. Here’s a summary of the most
              important changes.
            </p>
          </Band>

          <Band background={WHITE} padding="40px 40px 16px">
            <h2 style={sectionTitle}>Updates for All Members</h2>
            <Item
              title="Receipt Privacy and Verification"
              text={[
                'While a receipt is awaiting verification, the business you purchased from can view the receipt image, transaction amount, date, and your first name and last initial.',
                'Our updated Terms expressly prohibit businesses from using this information for any purpose other than verifying your purchase.',
                'Before submitting a receipt, please cover any sensitive information you do not wish to share, such as payment card details. Leave the business name, date, and total visible so the purchase can be verified.',
              ]}
            />
            <Item
              title="Public Content and Private Submissions"
              text={[
                'Our updated Terms more clearly distinguish between content you share publicly and information you submit privately.',
                'We’ve also rewritten our license to use reviews, public photos, and posts. It is no longer perpetual. It lasts while your content is on the platform and for a reasonable time afterward. It allows us to feature your content on the platform, in newsletters, and on social media. We’ll ask for your separate permission before using your face, your words as a testimonial, or a personal photo in a paid ad.',
                'Receipts and business claim or verification documents are private. We do not publish these documents, and our permission to use them ends when they are deleted.',
              ]}
            />
            <Item
              title="Artificial Intelligence and Your Information"
              text={[
                'Our updated Privacy Policy provides additional information about how Anthropic, the company behind Claude, processes information submitted through our AI-powered features.',
                'Under its applicable terms, Anthropic may not use the information we submit to train its AI models. Anthropic states that it generally deletes submitted information and generated responses within 30 days, subject to certain legal and security exceptions.',
              ]}
            />
            <Item
              title="Paid Plans and Account Eligibility"
              text={[
                'Our updated Terms clarify that an account ban ends any associated paid subscription. If the ban is for a material breach of our Terms, amounts already paid are not refunded, except where the law requires otherwise. If we reverse a ban after an appeal, we’ll make up the paid time you lost.',
                'They also confirm that our standard subscription prices are the same for every business, regardless of ownership.',
              ]}
            />
          </Band>

          <Band background={LIGHT} padding="40px 40px 16px">
            <h2 style={sectionTitle}>Updates for Business Owners</h2>
            <Item
              title="Expanded Website Imports"
              text={[
                `Beginning ${effective}, our website import feature will be able to review additional publicly available information to help you build and maintain your business Page.`,
                'In addition to the public webpage you provide, we’ll be able to review up to four additional public pages on the same website and, where applicable, your Shopify store’s public product catalog.',
              ]}
            />
            <Item
              title="When We Access Your Website"
              text={[
                'We’ll review your website when you request an import. We may also review it when you open your Page editor or begin setting up your Page if a website is listed but no services have been added.',
              ]}
            />
            <Item
              title="AI-Assisted Suggestions"
              text={[
                'We’ll use information from these public pages, including applicable Shopify product names and types, to generate suggestions for your business Page. These may include services, operating hours, pricing, and answers to frequently asked questions.',
                'Before sending this information to Anthropic, we apply filters designed to remove the Page owner’s name, email addresses, telephone numbers, and street addresses. These filters may not identify every instance.',
              ]}
            />
            <Item
              title="Saving Additional Information"
              text={[
                'If you save an import that includes information beyond your current plan’s limits, we may retain those additional details privately so you can add them to your Page if you upgrade.',
                'For additional photos, we retain only the image link and description. You can remove saved suggestions at any time.',
              ]}
            />
            <Item
              title="You Remain in Control"
              text={[
                'Nothing is published to your business Page without your approval. You can review, edit, or decline suggested information, and we do not retain copies of the webpages we access.',
              ]}
            />
          </Band>

          <Band background={WHITE} padding="24px 40px 16px">
            <div style={amberLine}>
              <h2 style={{ ...sectionTitle, margin: '0 0 12px' }}>
                Corrections to Our Current Privacy Policy
              </h2>
              <p style={itemText}>
                We identified statements in our existing Privacy Policy that did not accurately
                describe our practices, and some details that were missing. We have corrected them,
                and the corrections are already in effect.
              </p>
            </div>
            <Item
              title="How We Record Your Activity"
              text={[
                'Our previous Privacy Policy stated that information about your activity was stored in anonymized form.',
                'When you’re signed in, certain activities, including the Pages you view and save and your interactions with buttons such as Call and Website, are associated with your account. This allows us to provide features such as recently viewed Pages and personalized recommendations.',
                'Business owners receive activity totals without your identity. If you delete your account, we remove the connection between your account and these activity records. The Global Privacy Control browser setting stops our separate page-visit records, but not these activity records.',
              ]}
            />
            <Item
              title="Community Spending Totals"
              text={[
                'Our previous Privacy Policy stated that publicly displayed spending totals could not be traced back to an individual.',
                'We do not publicly display who submitted a receipt or the amount of an individual receipt. However, someone monitoring changes in public totals or comparing different totals may, in certain circumstances, be able to determine the amount of an individual transaction.',
                'We’ve updated our Privacy Policy to explain this possibility more accurately.',
              ]}
            />
            <Item
              title="Receipt Photos"
              text={[
                'Our previous Privacy Policy stated that a business verifying your receipt never sees your email address. We do not give the business your account email address, but anything printed on the receipt may be visible in the photo.',
                'We delete receipt photos 12 months after the receipt is reviewed, or when you delete your account, whichever comes first.',
              ]}
            />
            <Item
              title="Search and Voyage AI"
              text={[
                'When Cue, our AI assistant, or a quick answer looks for related businesses, the words you type are sent to a company called Voyage AI. Our previous Privacy Policy stated that nothing sent would say who you are.',
                'We do not attach your account, location, or IP address, but anything you type can be part of what we send. Please leave out sensitive personal information.',
              ]}
            />
            <Item
              title="Additional Information We Collect"
              text={[
                'We’ve added details about information we already collect through bookings, messages, business claims, creator pages, ownership labels, paid plans, reports, and our mailing list.',
              ]}
            />
          </Band>

          <Band background={LIGHT} padding="40px 40px 32px">
            <h2 style={sectionTitle}>Review the Updated Policies</h2>
            <Button className="btn" href={`${siteUrl}/privacy/upcoming`} style={button}>
              Read the Updated Privacy Policy
            </Button>
            <div style={buttonGap}>&nbsp;</div>
            <Button className="btn" href={`${siteUrl}/terms/upcoming`} style={button}>
              Read the Updated Terms of Service
            </Button>
            <h2 style={{ ...sectionTitle, margin: '36px 0 12px' }}>What This Means for You</h2>
            <p style={closing}>No action is required to continue using The BLACQList.</p>
            <p style={closing}>
              {`With the exception of the corrections described above, our current policies remain in effect until ${effective}.`}
            </p>
            <p style={closing}>
              {`Your continued use of The BLACQList on or after ${effective}, constitutes acceptance of the updated Terms of Service and Privacy Policy. If you do not agree to the updated policies, please discontinue your use of the platform. You may delete your account at any time through your account settings.`}
            </p>
            <p style={closing}>
              If you have questions about these updates or how we handle your information, please
              contact us at{' '}
              <a href="mailto:privacy@theblacqlist.com" style={link}>
                privacy@theblacqlist.com
              </a>
              .
            </p>
            <p style={closing}>
              Thank you for being part of The BLACQList and for trusting us with your information.
            </p>
            <p style={{ ...closing, color: INK, fontWeight: 600 }}>The BLACQList Team</p>
            <div style={footer}>
              <p style={footerText}>
                You’re receiving this notice because you have an account with The BLACQList. We send
                important policy and service-related communications to all registered account holders,
                regardless of marketing email preferences.
              </p>
              <p style={footerText}>
                BLACQList, LLC
                <br />
                3133 Maple Dr NE, Ste 240 #1130
                <br />
                Atlanta, GA 30305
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

const itemText: React.CSSProperties = { ...paragraph, margin: '0 0 28px' }

const itemTextMore: React.CSSProperties = { ...paragraph, margin: '0 0 12px' }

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

const openingLink: React.CSSProperties = { color: GOLD, textDecoration: 'underline' }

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
