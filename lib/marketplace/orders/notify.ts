import 'server-only'

import { adminNotificationRecipients } from '@/lib/email/adminRecipients'
import { sendEmail } from '@/lib/email/resend'
import { OrderHeldEmail, orderHeldSubject } from '@/lib/email/templates/shop-order'

// Ticket 227/228. The admin alert and the best-effort wrapper the order code
// shares. Moved out of parts.ts so lib/marketplace/refunds.ts can use them.

export async function alertAdmins(publicRef: string, reason: string, orderId: string): Promise<void> {
  const to = adminNotificationRecipients()
  if (to.length === 0) {
    console.error(`[order] ${publicRef} needs a person and there are no admin recipients: ${reason}`)
    return
  }
  await safely('admin alert', () =>
    sendEmail({ to, subject: orderHeldSubject(publicRef), react: OrderHeldEmail({ publicRef, reason, orderId }) })
  )
}

export async function safely(what: string, run: () => Promise<unknown>): Promise<void> {
  try {
    await run()
  } catch (err) {
    console.error(`[order] ${what} failed:`, err instanceof Error ? err.message : err)
  }
}
