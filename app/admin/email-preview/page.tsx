import type { Metadata } from 'next'

import { EmailPreviewForm } from '@/components/admin/EmailPreviewForm'
import { HabitEmailPreviews } from '@/components/admin/HabitEmailPreviews'
import { ShopSellerEmailPreviews } from '@/components/admin/ShopSellerEmailPreviews'

export const metadata: Metadata = { title: 'Email Preview' }

/**
 * See a tester email exactly as a tester will, then copy it into Gmail. Two
 * emails: the invite for someone new, and the update for people already
 * testing (finish the guide, a first look at The Collective).
 *
 * No guard call here: app/admin/layout.tsx already awaits requireAdmin(), so
 * every page under /admin is behind it. The server action this page posts to
 * checks the session itself, because an action is its own endpoint and does
 * not inherit the layout's guard.
 *
 * This page renders and copies. It never sends: tester email goes from the
 * founder's own mailbox, one recipient at a time (GATE-COMMS).
 */
export default function AdminEmailPreviewPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-2xl text-brand-black">Email Preview</h1>
        <p className="font-subhead text-sm text-charcoal-soft mt-0.5">
          Pick the invite or the tester update, paste a one-tap link from the Testers page, and say
          who it is for. See the email rendered, then copy it into a Gmail compose window. An invite
          made with a Shared link can be forwarded until the tester spots are filled; every other
          email goes to one person. Nothing is sent from this page.
        </p>
      </div>

      <EmailPreviewForm />

      <ShopSellerEmailPreviews />

      <HabitEmailPreviews />
    </div>
  )
}
