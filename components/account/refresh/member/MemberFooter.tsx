import Link from 'next/link'

import { FOCUS_RING } from '@/components/account/refresh/look'
import { signOutAction } from '@/lib/actions/auth/signOut'
import { isFeatureEnabled } from '@/lib/env'

/** Round 3 member footer: Notifications (with habits on) and Sign Out. Settings is a row above. */
export function MemberFooter() {
  return (
    <footer className="flex flex-wrap items-center gap-x-6 border-t border-hairline pt-4">
      {isFeatureEnabled('habits') && (
        <Link
          href="/account/notifications"
          className={`inline-flex min-h-11 items-center font-subhead text-sm font-semibold text-charcoal underline underline-offset-2 hover:text-ink ${FOCUS_RING}`}
        >
          Notifications
        </Link>
      )}
      <form action={signOutAction}>
        <button
          type="submit"
          className={`inline-flex min-h-11 items-center font-subhead text-sm font-semibold text-red-800 underline underline-offset-2 hover:text-red-900 ${FOCUS_RING}`}
        >
          Sign Out
        </button>
      </form>
    </footer>
  )
}
