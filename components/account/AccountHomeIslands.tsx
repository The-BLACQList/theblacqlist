import { after } from 'next/server'

import { Skeleton } from '@/components/ui/skeleton'
import { ResumeCard } from '@/components/account/ResumeCard'
import { SinceYouLastCame } from '@/components/account/SinceYouLastCame'
import { ThisWeekNearYou } from '@/components/account/ThisWeekNearYou'
import { WeeklyEditCard } from '@/components/account/WeeklyEditCard'
import { loadResume, type ResumeOptions } from '@/lib/account/resume'
import { bumpVisit, loadSinceLastCame } from '@/lib/account/sinceLastCameData'
import { loadYourWeek } from '@/lib/account/yourWeekData'
import { createServiceClient, type createClient } from '@/lib/supabase/server'

// Ticket 383 (My Account H6): the two blocks that read the most stream in on
// their own, each behind a Suspense boundary on the overview, so the greeting
// and the rest of the page never wait for them. Both use the reads shared in
// lib/account/memberReads.ts, so the city, zone, saves and interests are read
// once per view. Behind FEATURE_ACCOUNT_HOME.

type Client = Awaited<ReturnType<typeof createClient>>

/** This Week Near You (381), with the Weekly Edit offer when the week has no cards to carry it. */
export async function WeekIsland({
  supabase,
  userId,
  interests,
  offerEdit,
}: {
  supabase: Client
  userId: string
  interests: string[]
  offerEdit: boolean
}) {
  const week = await loadYourWeek(supabase, userId, { interests })
  return (
    <>
      <ThisWeekNearYou week={week} offerEdit={offerEdit} />
      {offerEdit && week.hero === null && <WeeklyEditCard />}
    </>
  )
}

/**
 * Since You Last Came (382, members) beside Pick Up Where You Left Off (379).
 * Side by side when both show; either alone takes the row; nothing, no gap.
 * The visit window moves on after the response, so this render shows the
 * window it read.
 */
export async function NotesIsland({
  supabase,
  userId,
  interests,
  member,
  resumeOptions,
}: {
  supabase: Client
  userId: string
  interests: string[]
  member: boolean
  /** On staging/shop: the Shop rows (a stale Saved List, a draft product). */
  resumeOptions?: ResumeOptions
}) {
  const [resume, since] = await Promise.all([
    loadResume(supabase, userId, resumeOptions),
    member ? loadSinceLastCame(supabase, userId, { interests }) : null,
  ])
  if (since) after(() => bumpVisit(createServiceClient(), userId))
  return (
    <div className="grid gap-6 empty:hidden md:auto-cols-fr md:grid-flow-col">
      {since && <SinceYouLastCame since={since} />}
      <ResumeCard items={resume} />
    </div>
  )
}

export function WeekSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true">
      <span className="sr-only" role="status">
        Loading This Week Near You
      </span>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-56 bg-hairline" />
        <Skeleton className="h-4 w-40 bg-hairline" />
      </div>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3 md:grid-rows-2">
        <Skeleton className="aspect-[3/2] bg-hairline md:col-span-2 md:row-span-2 md:aspect-auto md:min-h-[320px]" />
        <Skeleton className="aspect-[3/2] bg-hairline" />
        <Skeleton className="aspect-[3/2] bg-hairline" />
      </div>
    </div>
  )
}

export function NotesSkeleton() {
  return <Skeleton className="h-40 rounded-2xl bg-hairline" aria-hidden="true" />
}
