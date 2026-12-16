import 'server-only'

import { sendEmail } from '@/lib/email/resend'
import { BusinessRepliedEmail, businessRepliedSubject } from '@/lib/email/templates/habit-alerts'
import { CUSTOMER_INBOX_PATH } from '@/lib/messaging/constants'
import { localClock } from '@/lib/notify/clock'
import { habitFooter, habitLink } from '@/lib/notify/footer'
import { claimSend, type ClaimResult } from '@/lib/notify/send'
import { listUnsubscribeHeaders } from '@/lib/notify/token'
import type { createServiceClient } from '@/lib/supabase/server'

// Ticket 366: "A Business Replied" (habit plan D2). When an owner answers in a
// thread, the customer gets one email, if they turned the switch on. The ref
// is the conversation and the customer's local day, so a busy chat sends one
// email a day at most, and the 2-a-week alert cap still holds (claimSend).
// It goes right away: a reply is worth reading while the chat is warm.

type Service = ReturnType<typeof createServiceClient>

export type RepliedResult = ClaimResult | 'no_postal' | 'no_email' | 'no_listing'

export interface RepliedDeps {
  send?: typeof sendEmail
  emailOf?: (service: Service, userId: string) => Promise<string | null>
}

export const repliedRef = (conversationId: string, date: string) => `conv:${conversationId}:${date}`

async function defaultEmailOf(service: Service, userId: string): Promise<string | null> {
  const { data } = await service.auth.admin.getUserById(userId)
  return data?.user?.email ?? null
}

export async function notifyBusinessReplied(
  service: Service,
  {
    conversationId,
    listingId,
    customerUserId,
    now = new Date(),
  }: { conversationId: string; listingId: string; customerUserId: string; now?: Date },
  deps: RepliedDeps = {}
): Promise<RepliedResult> {
  // Most customers have the switch off: one cheap read before anything else.
  const { data: pref, error } = await service
    .from('notification_prefs')
    .select('business_replied, timezone')
    .eq('user_id', customerUserId)
    .maybeSingle()
  if (error) return 'error'
  if (!pref?.business_replied) return 'off'

  const footer = habitFooter(customerUserId, 'business_replied')
  if (!footer) return 'no_postal'

  const { data: listing } = await service.from('listings').select('name').eq('id', listingId).maybeSingle()
  if (!listing?.name) return 'no_listing'

  const address = await (deps.emailOf ?? defaultEmailOf)(service, customerUserId).catch(() => null)
  if (!address) return 'no_email'

  const { date } = localClock(now, pref.timezone)
  const claim = await claimSend(service, {
    userId: customerUserId,
    kind: 'business_replied',
    ref: repliedRef(conversationId, date),
    now,
  })
  if (claim !== 'claimed') return claim

  await (deps.send ?? sendEmail)({
    to: address,
    subject: businessRepliedSubject(listing.name),
    react: (
      <BusinessRepliedEmail
        businessName={listing.name}
        buttonUrl={habitLink(`${CUSTOMER_INBOX_PATH}/${conversationId}`, 'business_replied')}
        footer={footer}
      />
    ),
    headers: listUnsubscribeHeaders(customerUserId, 'business_replied'),
  })
  return 'claimed'
}
