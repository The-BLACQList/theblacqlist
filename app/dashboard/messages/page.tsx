import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { requireOwner } from '@/lib/dashboard/guard'
import { isFeatureEnabled } from '@/lib/env'
import { listInbox } from '@/lib/messaging/loaders'
import { isUuid, parseInboxTab } from '@/lib/messaging/rules'
import { OwnerMessagesView } from '@/components/signed-in/inbox/OwnerMessagesView'

export const metadata: Metadata = { title: 'Messages | Dashboard' }

interface Props {
  searchParams: Promise<{ listing?: string; tab?: string }>
}

/**
 * The one inbox (owner-experience round 2, 2026-11-13). Customers: people
 * writing to my pages. Job applicants / Event guests: anyone asking about one
 * of my postings (part H; shown only with postings or threads there).
 * Businesses: pages writing to mine, and every thread I started with another
 * business, as me or as one of my pages.
 */
export default async function OwnerMessagesPage({ searchParams }: Props) {
  if (!isFeatureEnabled('messaging')) notFound()
  const owner = await requireOwner()
  const { listing, tab: rawTab } = await searchParams
  const tab = parseInboxTab(rawTab)
  const listingFilter = listing && isUuid(listing) ? listing : null

  const supabase = await createClient()
  const { items, pages, postings, tabs, unread, error } = await listInbox(supabase, owner.user.id, tab, listingFilter)

  const activeFilter = listingFilter && pages.some((p) => p.id === listingFilter) ? listingFilter : null
  // A posting's own id (from its page's "View inbox") filters too; it has no chip.
  const postingFilter = listingFilter ? (postings.find((p) => p.id === listingFilter) ?? null) : null

  // Ticket 425 (Signed-In Refresh): the Inbox template. Off, the page below is unchanged.
  return (
    <OwnerMessagesView
      inbox={{ items, pages, tabs, unread, error }}
      tab={tab}
      activeFilter={activeFilter}
      postingFilter={postingFilter}
    />
  )
}
