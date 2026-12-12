import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'

import { sendEmail } from '@/lib/email/resend'
import {
  RefundedEmail,
  SellerRefundEmail,
  refundedSubject,
  sellerRefundSubject,
} from '@/lib/email/templates/shop-buyer-protection'
import { getAppUrl } from '@/lib/env'
import { sellerContact } from '@/lib/marketplace/reviewDecisions'
import type { Database } from '@/lib/supabase/types'

import { buyerOrderUrl } from './guestLink'
import { safely } from './notify'

// Ticket 228. The two emails a plain refund sends (a seller's refund, a
// shopper's digital refund, an admin refund outside a case): "refunded" to
// the shopper, "you refunded" to the seller with what comes off a future
// payout.

type Service = SupabaseClient<Database>

export async function emailRefund(
  service: Service,
  args: {
    partId: string
    listingId: string
    order: { public_ref: string; email: string; profile_id: string | null }
    amountCents: number
    owedCents: number
  }
): Promise<void> {
  const contact = await sellerContact(service, args.listingId).catch(() => ({ email: null, shopName: 'A Shop' }))
  const { data: after } = await service
    .from('seller_orders')
    .select('refunded_cents, items_cents, shipping_cents, tax_cents')
    .eq('id', args.partId)
    .maybeSingle()
  const full = !!after && after.refunded_cents >= after.items_cents + after.shipping_cents + after.tax_cents
  await safely('refund email (shopper)', () =>
    sendEmail({
      to: args.order.email,
      subject: refundedSubject(contact.shopName),
      react: RefundedEmail({
        shopName: contact.shopName,
        publicRef: args.order.public_ref,
        amountCents: args.amountCents,
        full,
        orderUrl: buyerOrderUrl(args.order),
      }),
    })
  )
  if (!contact.email) return
  await safely('refund email (seller)', () =>
    sendEmail({
      to: contact.email!,
      subject: sellerRefundSubject(args.order.public_ref),
      react: SellerRefundEmail({
        shopName: contact.shopName,
        publicRef: args.order.public_ref,
        amountCents: args.amountCents,
        owedCents: args.owedCents,
        siteUrl: getAppUrl(),
      }),
    })
  )
}
