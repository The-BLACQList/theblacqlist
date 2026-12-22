import { notFound, redirect } from 'next/navigation'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { isFeatureEnabled } from '@/lib/env'
import { loadFinishData } from '@/lib/listings/finishData'
import { PageFinishView } from '@/components/listings/PageFinishView'
import { LOOK_NEW } from '@/components/account/refresh/look'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'

export const metadata = {
  title: 'Finish Your Page',
  robots: { index: false },
}

interface Props {
  params: Promise<{ listingId: string }>
  searchParams: Promise<{ warning?: string; drafts?: string; from?: string; site?: string }>
}

// Step two of /add-business (ticket 126): the draft exists, now the owner fills
// in the rest beside a live view of the page and sends it for review.
export default async function FinishPage({ params, searchParams }: Props) {
  const [{ listingId }, { warning, drafts, from, site }] = await Promise.all([params, searchParams])
  if (!/^[0-9a-f-]{36}$/i.test(listingId)) notFound()

  const [supabase, user] = await Promise.all([createClient(), getRequestUser()])
  if (!user) redirect(`/sign-in?next=/add-business/finish/${listingId}`)

  const data = await loadFinishData(supabase as unknown as SupabaseClient, listingId, user.id)
  if (!data) notFound()

  const storageUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public`
  // Drafts for a new page (ticket 128). Flag off: nothing changes on this page.
  const onboardingDrafts =
    isFeatureEnabled('aiOnboarding') && data.status === 'draft' && data.entityType !== 'creator'
      ? { autoStart: drafts === '1', aboutFromSite: from === 'site' }
      : undefined

  // Ticket 392: the Fill card when the owner skipped step 0 (`site=1` means they used it).
  const fillCard = isFeatureEnabled('fillFromSite') && data.status === 'draft' && site !== '1'

  return (
    <main {...LOOK_NEW} className="min-h-screen bg-[#F4F4F7] px-4 pt-16 pb-16">
      <div className="mx-auto max-w-[1100px] py-10">
        <div className="mb-8">
          <PageHeader
            eyebrow="Get Listed"
            title="Finish Your Page"
            sub="Your draft is saved. Add what you have, skip what you don&rsquo;t, and send it for review whenever you&rsquo;re ready."
          />
        </div>

        <PageFinishView
          data={data}
          mode="new"
          warning={warning === 'request' ? 'request' : null}
          storageUrl={storageUrl}
          onboardingDrafts={onboardingDrafts}
          fillCard={fillCard}
          findServices={isFeatureEnabled('importFullFill')}
        />
      </div>
    </main>
  )
}
