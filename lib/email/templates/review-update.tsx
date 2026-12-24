import { Text } from '@react-email/components'
import { REPLY_TO_UPDATE_LINE, firstReviewLine } from '@/lib/email/newReviewCopy'
import { ReviewEmailFrame, paragraph } from '@/lib/email/templates/new-review'

interface ReviewUpdateEmailProps {
  listingName: string
  /** First name and last initial only, e.g. "Jasmine R.". Never an email. */
  reviewer: string
  /** The first review's stars and date. Neither changes with an update. */
  rating: number
  firstReviewDate: string
  /** Already capped by reviewExcerpt(). */
  excerpt: string | null
  /** Full URL of the reviews on the public page. */
  updateUrl: string
  /** Starter and up can reply (canAccess(tier, 'review_response')). */
  canReply: boolean
  /** Full URL of the upgrade page for this listing, shown to Free owners. */
  upgradeUrl: string
  siteUrl?: string
}

/** Sent to a page owner when a reviewer's update goes live (ticket 478). */
export function ReviewUpdateEmail({
  listingName,
  reviewer,
  rating,
  firstReviewDate,
  excerpt,
  updateUrl,
  canReply,
  upgradeUrl,
  siteUrl = 'https://theblacqlist.com',
}: ReviewUpdateEmailProps) {
  return (
    <ReviewEmailFrame
      listingName={listingName}
      preview={`${reviewer} updated their review of ${listingName}.`}
      eyebrowText="A Review Update"
      headingText={`${reviewer} Updated Their Review`}
      quoted={excerpt}
      readLabel="Read the Update"
      readUrl={updateUrl}
      replyLine={canReply ? REPLY_TO_UPDATE_LINE : null}
      upgradeUrl={upgradeUrl}
      siteUrl={siteUrl}
    >
      <Text style={paragraph}>{firstReviewLine(listingName, rating, firstReviewDate)}</Text>
    </ReviewEmailFrame>
  )
}
