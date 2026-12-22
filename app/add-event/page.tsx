import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { isFeatureEnabled } from '@/lib/env'
import { SubmitEventForm } from '@/components/listings/SubmitEventForm'
import { LOOK_NEW } from '@/components/account/refresh/look'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'

export const metadata = {
  title: 'Add an Event',
  description: 'List a Black-owned or Black-centered event on The BLACQList.',
}

// Required, not incidental: a flag read during static prerendering is baked into
// the HTML at BUILD time, so flipping FEATURE_POSTING_SUBMISSIONS and redeploying
// the same commit would not change what this route serves. See lib/env.ts.
export const dynamic = 'force-dynamic'

export default async function AddEventPage() {
  if (!isFeatureEnabled('postingSubmissions')) notFound()

  const [supabase, user] = await Promise.all([createClient(), getRequestUser()])

  if (!user) redirect('/sign-in?next=/add-event')

  const { data: categories } = await supabase
    .from('categories')
    .select('id, name, slug, parent_id')
    .eq('is_active', true)
    .order('display_order')

  return (
    <main {...LOOK_NEW} className="min-h-screen bg-[#F4F4F7] px-4 pt-16 pb-16">
      <div className="mx-auto max-w-[680px] py-10">
        <div className="mb-8">
          <PageHeader
            eyebrow="Get Listed"
            title="Add an Event"
            sub="Share a Black-owned or Black-centered event. Submissions are reviewed by our team before going live."
          />
        </div>

        <SubmitEventForm categories={categories ?? []} />
      </div>
    </main>
  )
}
