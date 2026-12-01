import { AccountStandingLayout, StandingBox, StandingParagraph } from './account-standing-layout'

// Ticket 303. Sent when an admin lifts a restriction or a ban.

export const ACCOUNT_STANDING_LIFTED_SUBJECT = 'Your Account on The BLACQList Is Back in Good Standing'

export function AccountStandingLiftedEmail({
  was,
  guidelinesUrl = 'https://theblacqlist.com/guidelines',
  siteUrl = 'https://theblacqlist.com',
}: {
  /** What was lifted. */
  was: 'restricted' | 'banned'
  guidelinesUrl?: string
  siteUrl?: string
}) {
  return (
    <AccountStandingLayout
      preview="Your account is back in good standing."
      eyebrow="Account Update"
      heading="Your account is back in good standing."
      guidelinesUrl={guidelinesUrl}
      siteUrl={siteUrl}
    >
      <StandingParagraph>
        A person on our team looked again and lifted the {was === 'banned' ? 'ban' : 'restriction'} on
        your account on The BLACQList.
      </StandingParagraph>
      <StandingBox label="What Changed">
        {was === 'banned'
          ? 'You can sign in again. Pages we took down stay down for now. Reply to this email and we will look at putting them back one at a time.'
          : 'You can post again, and your business pages are back in Discover and search.'}
      </StandingBox>
      <StandingParagraph>Thank you for helping keep The BLACQList a place where Black-owned businesses can grow.</StandingParagraph>
    </AccountStandingLayout>
  )
}
