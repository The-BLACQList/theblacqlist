import { AccountStandingLayout, StandingBox, StandingParagraph } from './account-standing-layout'

// Ticket 303. Sent when an admin bans an account. Wording follows /guidelines
// section 1 (ticket 299). The person can't sign in, so replying to this email
// is the only way to appeal.

export const ACCOUNT_BANNED_SUBJECT = 'Your Account on The BLACQList Is Banned'

export function AccountBannedEmail({
  reasonPlain,
  appealBy,
  planEnded,
  guidelinesUrl = 'https://theblacqlist.com/guidelines',
  siteUrl = 'https://theblacqlist.com',
}: {
  reasonPlain: string
  /** "December 15, 2026" */
  appealBy: string
  /** True when a paid plan was cancelled with the ban. */
  planEnded: boolean
  guidelinesUrl?: string
  siteUrl?: string
}) {
  return (
    <AccountStandingLayout
      preview="Your account is banned. What changed and how to appeal."
      eyebrow="Account Update"
      heading="Your account is banned."
      guidelinesUrl={guidelinesUrl}
      siteUrl={siteUrl}
    >
      <StandingParagraph>
        A person on our team banned your account on The BLACQList because of {reasonPlain}.
      </StandingParagraph>
      <StandingBox label="What Changed">
        You can&apos;t sign in. Everything you posted is hidden, and your business pages are down and
        can&apos;t be added again.
        {planEnded ? ' Your paid plan has ended, with no refund.' : ''}
      </StandingBox>
      <StandingParagraph>
        You can appeal once. Reply to this email by {appealBy} and tell us what you think we got
        wrong. We will look again and send you our final answer.
      </StandingParagraph>
    </AccountStandingLayout>
  )
}
