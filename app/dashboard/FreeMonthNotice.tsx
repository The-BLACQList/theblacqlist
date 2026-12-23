import Link from 'next/link'
import { getFreeMonthState } from '@/lib/tour/freeMonth'
import { waitingCopy } from './upgrade/FreeMonthCard'
import { Notice } from '@/components/signed-in/kit/Notice'
import { BTN_SECONDARY } from '@/components/signed-in/member/look'

// The dashboard home's line about the free month, only for an owner tester
// whose link had no page (2026-10-11). /dashboard/upgrade needs a page to
// open, so while they have none this is the one place that says the month is
// saved. Once a page of theirs is live it points to the card. Owners whose
// link named a page see the card on /dashboard/upgrade as before.
export async function FreeMonthNotice() {
  const state = await getFreeMonthState()
  if (!state) return null

  const ready = state.status === 'pick' || (state.status === 'ready' && state.attach)
  if (state.status !== 'waiting' && !ready) return null

  // Ticket 422: a kit Notice, no gold on light.
  return (
    <Notice
      title="Your Free Month"
      action={
        state.status === 'waiting' ? undefined : (
          <Link href="/dashboard/upgrade#free-month" className={BTN_SECONDARY}>
            Use Your Free Month
          </Link>
        )
      }
    >
      {state.status === 'waiting'
        ? waitingCopy(state.hasPage)
        : 'Your page is live, so your free month is ready to use.'}
    </Notice>
  )
}
