import type { ReactNode } from 'react'
import { Body, Button, Container, Head, Html, Preview, Section, Text } from '@react-email/components'

// Ticket 223 (+355). The emails a Shop seller gets when a person looks at a
// product: approved, not approved, a strike, the shop paused at 3 strikes,
// and the Proof Photo request with its day 5 reminder and day 8 hidden
// notice. Ticket 224 adds payouts (set up, Stripe needs more, a payout
// bounced) and the INFORM Act notices. Same look as
// account-standing-layout.tsx. Previews on /admin/email-preview.

const SITE = 'https://theblacqlist.com'

export function ShopSellerLayout({
  preview,
  eyebrow,
  heading,
  buttonLabel,
  buttonUrl,
  children,
}: {
  preview: string
  eyebrow: string
  heading: string
  buttonLabel: string
  buttonUrl: string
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
            <Button href={buttonUrl} style={button}>
              {buttonLabel}
            </Button>
          </Section>
          <Section style={footer}>
            <Text style={footerText}>© {new Date().getFullYear()} The BLACQList. All rights reserved.</Text>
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

export function P({ children }: { children: ReactNode }) {
  return <Text style={paragraph}>{children}</Text>
}

export function Box({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Section style={box}>
      <Text style={boxLabel}>{label}</Text>
      <Text style={boxText}>{children}</Text>
    </Section>
  )
}

const productsUrl = (siteUrl: string) => `${siteUrl}/dashboard/products`

// ─── Approved ────────────────────────────────────────────────────────────────

export const PRODUCT_APPROVED_SUBJECT = 'Your Product Is Approved'

export function ProductApprovedEmail({
  productName,
  trustedNow = false,
  siteUrl = SITE,
}: {
  productName: string
  /** This approval made the seller trusted: say what changes. */
  trustedNow?: boolean
  siteUrl?: string
}) {
  return (
    <ShopSellerLayout
      preview={`${productName} is approved and can be bought in the Shop.`}
      eyebrow="Shop Update"
      heading={`${productName} is approved.`}
      buttonLabel="Open Your Products"
      buttonUrl={productsUrl(siteUrl)}
    >
      <P>A person on our team looked at {productName} and approved it. Shoppers can find it and buy it in the Shop now.</P>
      {trustedNow && (
        <Box label="What Changes">
          Your next products go live as soon as you send them. We still look at some of them now and then, and
          a first item in a restricted category is still looked at before it shows.
        </Box>
      )}
    </ShopSellerLayout>
  )
}

// ─── Not approved ────────────────────────────────────────────────────────────

export const PRODUCT_REJECTED_SUBJECT = 'Your Product Was Not Approved'

export function ProductRejectedEmail({
  productName,
  reasonPlain,
  note,
  appealBy,
  siteUrl = SITE,
}: {
  productName: string
  reasonPlain: string
  note?: string | null
  /** "December 15, 2026" */
  appealBy: string
  siteUrl?: string
}) {
  return (
    <ShopSellerLayout
      preview={`${productName} was not approved. What to change and how to appeal.`}
      eyebrow="Shop Update"
      heading={`${productName} was not approved.`}
      buttonLabel="Open Your Products"
      buttonUrl={productsUrl(siteUrl)}
    >
      <P>A person on our team looked at {productName} and could not approve it, because {reasonPlain}.</P>
      {note ? <Box label="A Note from Our Team">{note}</Box> : null}
      <P>
        You can change the product in your dashboard and send it again. If you think we got it wrong, reply to this
        email by {appealBy} and we will look again.
      </P>
    </ShopSellerLayout>
  )
}

// ─── Strike ──────────────────────────────────────────────────────────────────

export const SELLER_STRIKE_SUBJECT = 'A Strike on Your Shop'

export function SellerStrikeEmail({
  productName,
  reasonPlain,
  strikes,
  limit,
  appealBy,
  siteUrl = SITE,
}: {
  productName: string
  reasonPlain: string
  strikes: number
  limit: number
  appealBy: string
  siteUrl?: string
}) {
  const left = Math.max(limit - strikes, 0)
  return (
    <ShopSellerLayout
      preview={`Your shop has ${strikes} of ${limit} strikes.`}
      eyebrow="Shop Standing"
      heading={`Your shop has ${strikes} of ${limit} strikes.`}
      buttonLabel="Read the Community Guidelines"
      buttonUrl={`${siteUrl}/guidelines`}
    >
      <P>
        We added a strike to your shop over {productName}, because {reasonPlain}.
      </P>
      <Box label="What It Means">
        {left > 0
          ? `At ${limit} strikes your shop is paused and your products leave the Shop. ${left} more would pause it.`
          : `At ${limit} strikes your shop is paused and your products leave the Shop.`}{' '}
        Each strike drops off 6 months after it was given.
      </Box>
      <P>If you think we got it wrong, reply to this email by {appealBy} and we will look again.</P>
    </ShopSellerLayout>
  )
}

// ─── Suspended ───────────────────────────────────────────────────────────────

export const SELLER_SUSPENDED_SUBJECT = 'Your Shop Is Paused'

export function SellerSuspendedEmail({ appealBy, siteUrl = SITE }: { appealBy: string; siteUrl?: string }) {
  return (
    <ShopSellerLayout
      preview="Your shop reached 3 strikes and is paused. Open orders still need to ship."
      eyebrow="Shop Standing"
      heading="Your shop is paused."
      buttonLabel="Open Your Dashboard"
      buttonUrl={`${siteUrl}/dashboard`}
    >
      <P>Your shop reached 3 strikes, so your products have left the Shop and shoppers can’t buy them.</P>
      <Box label="Open Orders">
        Orders placed before the pause still need to ship. Please fulfil them as usual: shoppers are counting on
        them.
      </Box>
      <P>
        Your business page stays up. You can appeal once: reply to this email by {appealBy} and tell us what you think
        we got wrong. We will look again and send you our final answer.
      </P>
    </ShopSellerLayout>
  )
}

// ─── Proof Photo ─────────────────────────────────────────────────────────────

export const PROOF_REQUESTED_SUBJECT = 'Please Send a Proof Photo'
export const PROOF_REMINDER_SUBJECT = 'Reminder: Your Proof Photo Is Due Soon'
export const PROOF_HIDDEN_SUBJECT = 'Your Product Is Hidden Until We See a Proof Photo'

function ProofHowTo({ shopName }: { shopName: string }) {
  return (
    <Box label="How to Take It">
      Take one photo of the item next to a handwritten note that says {shopName} and today’s date. Upload it from
      your Products page. It stays private to our team, and we delete it 90 days after we close the case.
    </Box>
  )
}

export function ProofRequestedEmail({
  productName,
  shopName,
  dueBy,
  note,
  appealBy,
  siteUrl = SITE,
}: {
  productName: string
  shopName: string
  dueBy: string
  note?: string | null
  appealBy: string
  siteUrl?: string
}) {
  return (
    <ShopSellerLayout
      preview={`We need a Proof Photo of ${productName} by ${dueBy}.`}
      eyebrow="Shop Update"
      heading={`Please send a Proof Photo of ${productName}.`}
      buttonLabel="Upload Your Proof Photo"
      buttonUrl={productsUrl(siteUrl)}
    >
      <P>
        We are taking a closer look at {productName} and need to see the real item. This is not a strike, and the
        product stays in the Shop while you send it.
      </P>
      <ProofHowTo shopName={shopName} />
      {note ? <Box label="A Note from Our Team">{note}</Box> : null}
      <P>
        Please send it by {dueBy}. If it doesn’t arrive by then, we hide the product until we approve a Proof Photo.
        If you think this request is a mistake, reply to this email by {appealBy}.
      </P>
    </ShopSellerLayout>
  )
}

export function ProofReminderEmail({
  productName,
  shopName,
  dueBy,
  siteUrl = SITE,
}: {
  productName: string
  shopName: string
  dueBy: string
  siteUrl?: string
}) {
  return (
    <ShopSellerLayout
      preview={`Your Proof Photo of ${productName} is due ${dueBy}.`}
      eyebrow="Shop Reminder"
      heading={`Your Proof Photo is due ${dueBy}.`}
      buttonLabel="Upload Your Proof Photo"
      buttonUrl={productsUrl(siteUrl)}
    >
      <P>We haven’t received a Proof Photo of {productName} yet. If it doesn’t arrive by {dueBy}, we hide the product.</P>
      <ProofHowTo shopName={shopName} />
    </ShopSellerLayout>
  )
}

export function ProofHiddenEmail({
  productName,
  shopName,
  siteUrl = SITE,
}: {
  productName: string
  shopName: string
  siteUrl?: string
}) {
  return (
    <ShopSellerLayout
      preview={`${productName} is hidden until we approve a Proof Photo.`}
      eyebrow="Shop Update"
      heading={`${productName} is hidden for now.`}
      buttonLabel="Upload Your Proof Photo"
      buttonUrl={productsUrl(siteUrl)}
    >
      <P>
        We didn’t receive a Proof Photo of {productName} in time, so we hid it from the Shop. This is not a strike.
        Send one any time and the product comes back once we approve it.
      </P>
      <ProofHowTo shopName={shopName} />
    </ShopSellerLayout>
  )
}

// ─── Payouts (ticket 224) ────────────────────────────────────────────────────

const sellUrl = (siteUrl: string) => `${siteUrl}/dashboard/sell`

export const PAYOUTS_READY_SUBJECT = 'Payouts Are Set Up'
export const STRIPE_NEEDS_INFO_SUBJECT = 'Stripe Needs More Information'
export const PAYOUT_FAILED_SUBJECT = 'A Payout Did Not Reach Your Bank'

export function PayoutsReadyEmail({ shopName, siteUrl = SITE }: { shopName: string; siteUrl?: string }) {
  return (
    <ShopSellerLayout
      preview={`Stripe finished checking ${shopName}. You can be paid for Shop orders.`}
      eyebrow="Shop Setup"
      heading="Your payouts are set up."
      buttonLabel="Finish Your Shop Setup"
      buttonUrl={sellUrl(siteUrl)}
    >
      <P>
        Stripe finished checking the details for {shopName}. When a shopper buys from you, your money goes to your
        Stripe account once you mark the order shipped, and Stripe pays it to your bank every Monday.
      </P>
      <Box label="What’s Next">
        Finish the steps left on your setup page. We look at a new shop’s first 3 products before they show in the
        Shop, which usually takes 1 to 2 business days.
      </Box>
    </ShopSellerLayout>
  )
}

export function StripeNeedsInfoEmail({
  shopName,
  needs,
  dueBy,
  siteUrl = SITE,
}: {
  shopName: string
  /** Plain words from requirementLabels(), e.g. "Your Bank Account". */
  needs: string[]
  /** "December 18, 2026", when Stripe set a deadline. */
  dueBy?: string | null
  siteUrl?: string
}) {
  return (
    <ShopSellerLayout
      preview={`Stripe needs a few more details for ${shopName} to keep payouts going.`}
      eyebrow="Shop Payouts"
      heading="Stripe needs more information."
      buttonLabel="Update Your Details"
      buttonUrl={sellUrl(siteUrl)}
    >
      <P>
        Stripe, who pays sellers for us, needs a few more details for {shopName}
        {dueBy ? ` by ${dueBy}` : ''}. Until then, payouts may pause and your products may leave the Shop.
      </P>
      {needs.length > 0 && <Box label="What Stripe Needs">{needs.join(', ')}</Box>}
      <P>It takes a few minutes. Open your setup page and pick Payouts with Stripe.</P>
    </ShopSellerLayout>
  )
}

export function PayoutFailedEmail({
  amount,
  reason,
  siteUrl = SITE,
}: {
  /** "$124.50" */
  amount: string
  /** Stripe's failure message, or a plain fallback. */
  reason: string
  siteUrl?: string
}) {
  return (
    <ShopSellerLayout
      preview={`Your bank sent back a payout of ${amount}. Check your bank details with Stripe.`}
      eyebrow="Shop Payouts"
      heading={`A payout of ${amount} did not reach your bank.`}
      buttonLabel="Check Your Bank Details"
      buttonUrl={sellUrl(siteUrl)}
    >
      <P>Your bank sent the payout back to Stripe. The money is safe in your Stripe balance.</P>
      <Box label="What the Bank Said">{reason}</Box>
      <P>
        Open your setup page and pick See Payouts to check or change your bank account. Stripe tries again once it
        is fixed.
      </P>
    </ShopSellerLayout>
  )
}

// ─── INFORM Act (ticket 224) ─────────────────────────────────────────────────

export const INFORM_REQUIRED_SUBJECT = 'We Need Your Seller Details'
export const INFORM_YEARLY_SUBJECT = 'Please Check Your Seller Details'
export const INFORM_PAUSED_SUBJECT = 'Your Shop Sales Are Paused'

function InformWhy() {
  return (
    <Box label="Why We Ask">
      A US law, the INFORM Consumers Act, asks online marketplaces to collect contact details from sellers with 200 or
      more sales and $5,000 or more in a year. Stripe already holds your bank and tax details, so we only need your
      name, address, email and phone.
    </Box>
  )
}

export function InformRequiredEmail({
  shopName,
  dueBy,
  siteUrl = SITE,
}: {
  shopName: string
  /** "December 21, 2026" */
  dueBy: string
  siteUrl?: string
}) {
  return (
    <ShopSellerLayout
      preview={`${shopName} has passed 200 sales. Please add your seller details by ${dueBy}.`}
      eyebrow="Shop Update"
      heading={`Congratulations, ${shopName} has passed 200 sales.`}
      buttonLabel="Add Your Seller Details"
      buttonUrl={sellUrl(siteUrl)}
    >
      <P>Please add your seller details by {dueBy}. It takes about 2 minutes.</P>
      <InformWhy />
      <P>If we don’t have them by {dueBy}, we pause your sales in the Shop until you add them. This is not a strike.</P>
    </ShopSellerLayout>
  )
}

export function InformYearlyEmail({
  shopName,
  dueBy,
  siteUrl = SITE,
}: {
  shopName: string
  dueBy: string
  siteUrl?: string
}) {
  return (
    <ShopSellerLayout
      preview={`Once a year we ask you to check the seller details for ${shopName}.`}
      eyebrow="Shop Update"
      heading="Please check your seller details."
      buttonLabel="Check Your Seller Details"
      buttonUrl={sellUrl(siteUrl)}
    >
      <P>
        Once a year we need you to check the seller details for {shopName}. Please confirm they’re current, or update
        them, by {dueBy}.
      </P>
      <InformWhy />
    </ShopSellerLayout>
  )
}

export function InformPausedEmail({ shopName, siteUrl = SITE }: { shopName: string; siteUrl?: string }) {
  return (
    <ShopSellerLayout
      preview={`Sales for ${shopName} are paused until you add your seller details.`}
      eyebrow="Shop Update"
      heading="Your Shop sales are paused."
      buttonLabel="Add Your Seller Details"
      buttonUrl={sellUrl(siteUrl)}
    >
      <P>
        We didn’t get your seller details in time, so your products are out of the Shop for now. This is not a strike.
        Add them any time and your products come back.
      </P>
      <P>Please still ship any open orders. Payouts for them carry on.</P>
      <InformWhy />
    </ShopSellerLayout>
  )
}

// ─── Styles ──────────────────────────────────────────────────────────────────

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
const paragraph: React.CSSProperties = { color: '#595758', fontSize: '15px', lineHeight: '1.6', margin: '0 0 16px' }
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
const boxText: React.CSSProperties = { color: '#595758', fontSize: '14px', lineHeight: '1.5', margin: 0 }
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
const footer: React.CSSProperties = { backgroundColor: '#F5F5F0', padding: '20px 32px', textAlign: 'center' }
const footerText: React.CSSProperties = { color: '#9B9B9B', fontSize: '12px', margin: '0 0 4px' }
const footerLink: React.CSSProperties = { color: '#9B9B9B', textDecoration: 'underline' }
