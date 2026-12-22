import type { Metadata } from 'next'
import { requireAdmin } from '@/lib/admin/guard'
import { getPendingCounts, toSidebarCounts } from '@/lib/admin/pendingCounts'
import { DecisionToastProvider } from '@/components/admin/refresh/DecisionToasts'
import { AdminSidebar } from '@/components/admin/AdminSidebar'
import { LookNewProvider } from '@/components/signed-in/LookNew'
import { LOOK_NEW } from '@/components/account/refresh/look'
import { isFeatureEnabled } from '@/lib/env'

export const metadata: Metadata = {
  title: {
    template: '%s | The BLACQList Admin',
    default: 'Admin | The BLACQList',
  },
  robots: { index: false, follow: false },
}

interface Props {
  children: React.ReactNode
}

export default async function AdminLayout({ children }: Props) {
  // Redirects to /sign-in if unauthenticated, to / if not admin/super_admin
  const { role } = await requireAdmin()
  // Queue depth rides the layout so every admin page, not only the overview,
  // shows what is waiting. Six head-only counts; the actions that change
  // them call revalidatePath('/admin', 'layout') so the pills follow.
  const pending = await getPendingCounts()

  // Ticket 426: the cool ground and the kit's new look, for every admin page.
  const on = isFeatureEnabled('signedInRefresh')
  const look = on ? LOOK_NEW : {}

  return (
    // Phones: the sidebar renders a sticky top bar + drawer and the page flows
    // below it. md and up: rail on the left, page beside it.
    <div {...look} className="min-h-screen bg-[#f5f5f7] look-new:bg-[#F4F4F7] lg:flex">
      <AdminSidebar role={role} counts={toSidebarCounts(pending)} />
      {/* Wide admin tables scroll inside this column, not the whole page. A
          sticky decision bar needs clip: a scroll box would hold it (428). */}
      <div className="min-w-0 flex-1 overflow-x-auto look-new:has-[[data-sticky-bar],[data-sticky-side]]:overflow-x-clip">
        {/* The new look's 44px floor (rule 16) for forms and buttons not on the kit yet (428, 429),
            and no weight over 600 for the same parts. */}
        <main className="max-w-[1200px] p-4 sm:p-6 md:p-8 look-new:[--font-weight-bold:600] look-new:[&_:is(button,select,input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]))]:min-h-11">
          {/* Ticket 428: the Undo toast, on the page from load. */}
          {on ? (
            <LookNewProvider on>
              <DecisionToastProvider>{children}</DecisionToastProvider>
            </LookNewProvider>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  )
}
