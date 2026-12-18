import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { SignedInFrame } from '@/components/account/SignedInFrame'
import { OwnerCue } from '@/components/dashboard/OwnerCue'
import { NavPending } from '@/components/dashboard/NavPending'
import { isFeatureEnabled } from '@/lib/env'
import { getShellData } from '@/lib/account/shellData'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // Auth-only gate: a signed-in user with zero listings reaches the dashboard and
  // sees an empty state rather than being bounced to /account. Per-listing routes
  // still enforce ownership via requireOwner().
  const user = await getRequestUser()
  if (!user) redirect('/sign-in?next=/dashboard')

  // The same menu as /account (ticket 252). A failed listings read counts as
  // having listings: a link that bounces beats hiding a real owner's tools.
  const data = await getShellData(user)
  const hasListings = data.isOwner

  return (
    <SignedInFrame data={data}>
      {/* An instant answer to a link tap while the next seller page loads. */}
      <Suspense fallback={null}>
        <NavPending />
      </Suspense>
      {children}
      {/* The owner Cue's corner button (ticket 203), like the visitor Cue's. */}
      {isFeatureEnabled('ownerCue') && hasListings && <OwnerCue />}
    </SignedInFrame>
  )
}
