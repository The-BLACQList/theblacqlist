import { AccountStandingLayout, StandingBox, StandingParagraph } from './account-standing-layout'

// Ticket 303. Sent when an admin restricts an account. Wording follows
// /guidelines section 2 (ticket 299).

export const ACCOUNT_RESTRICTED_SUBJECT = 'Your Account on The BLACQList Is Restricted'

export function AccountRestrictedEmail({
  reasonPlain,
  appealBy,
  guidelinesUrl = 'https://theblacqlist.com/guidelines',
  siteUrl = 'https://theblacqlist.com',
}: {
  /** The reason in plain words, e.g. "behavior that works against our goal of uplifting Black-owned businesses". */
  reasonPlain: string
  /** "December 15, 2026" */
  appealBy: string
  guidelinesUrl?: string
  siteUrl?: string
}) {
  return (
    <AccountStandingLayout
      preview="Your account is restricted. What changed and how to appeal."
      eyebrow="Account Update"
      heading="Your account is restricted."
      guidelinesUrl={guidelinesUrl}
      siteUrl={siteUrl}
    >
      <StandingParagraph>
        A person on our team restricted your account on The BLACQList because of {reasonPlain}.
      </StandingParagraph>
      <StandingBox label="What Changed">
        You can&apos;t post anything new (reviews, replies, messages, photos, posts or pages) until we
        lift the restriction. Your business pages stay up, but they don&apos;t appear in Discover or
        search while it is in place.
      </StandingBox>
      <StandingParagraph>
        You can appeal once. Reply to this email by {appealBy} and tell us what you think we got
        wrong. We will look again and send you our final answer.
      </StandingParagraph>
    </AccountStandingLayout>
  )
}
