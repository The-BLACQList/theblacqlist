import type { Metadata } from 'next'
import { requireAdmin } from '@/lib/admin/guard'
import { getPendingCounts, toSidebarCounts } from '@/lib/admin/pendingCounts'
import { DecisionToastProvider } from '@/components/admin/refresh/DecisionToasts'
import { AdminSidebar } from '@/components/admin/AdminSidebar'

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

  return (
    // Ticket 426: the cool ground for every admin page.
    // Phones: the sidebar renders a sticky top bar + drawer and the page flows
    // below it. md and up: rail on the left, page beside it.
    <div data-signed-in="" className="min-h-screen bg-[#F4F4F7] lg:flex">
      <AdminSidebar role={role} counts={toSidebarCounts(pending)} />
      {/* Wide admin tables scroll inside this column, not the whole page. A
          sticky decision bar needs clip: a scroll box would hold it (428). */}
      <div className="min-w-0 flex-1 overflow-x-auto has-[[data-sticky-bar],[data-sticky-side]]:overflow-x-clip">
        {/* The 44px floor (rule 16) for forms and buttons not on the kit yet (428, 429),
            and no weight over 600 for the same parts. */}
        <main className="max-w-[1200px] p-4 sm:p-6 md:p-8 [--font-weight-bold:600] [&_:is(button,select,input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]))]:min-h-11">
          {/* Ticket 428: the Undo toast, on the page from load. */}
          <DecisionToastProvider>{children}</DecisionToastProvider>
        </main>
      </div>
    </div>
  )
}
