'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'

import { ShareSheet } from '@/components/share/ShareSheet'
import { track } from '@/lib/analytics/client'
import { ANALYTICS_EVENTS } from '@/lib/analytics/constants'
import { OWNER_SHARE_SOURCE, ownerCardUrl } from '@/lib/dashboard/shareCard'
import { ownerCaption } from '@/lib/share/captions'

export interface OwnerShareButtonProps {
  listingId: string
  listingName: string
  listingSlug: string
  /** The live page's path, e.g. /atlanta/business/mamas-kitchen. */
  publicPath: string
  categoryName?: string | null
  cityName?: string | null
  className?: string
  children: React.ReactNode
  /** Open the sheet on load: the Share Your Page link in owner emails. */
  autoOpen?: boolean
  testId?: string
}

const noSubscribe = () => () => {}

/** The site's origin in the browser; empty on the server, so no sheet renders there. */
function useOrigin(): string {
  return useSyncExternalStore(
    noSubscribe,
    () => window.location.origin,
    () => ''
  )
}

/**
 * Share Your Page (ticket 359): the owner's own post, "Check out my business
 * on The BLACQList". The same share sheet visitors use, with the owner card,
 * an editable caption and owner_share links. Only rendered for a live page:
 * the share image is a 404 until then.
 */
export function OwnerShareButton({
  listingId,
  listingName,
  listingSlug,
  publicPath,
  categoryName,
  cityName,
  className,
  children,
  autoOpen = false,
  testId,
}: OwnerShareButtonProps) {
  // Opens on load for the Share Your Page link in owner emails.
  const [open, setOpen] = useState(autoOpen)
  const origin = useOrigin()
  const url = origin ? new URL(publicPath, origin).toString() : ''

  function trackOpen() {
    track({
      event_name: ANALYTICS_EVENTS.SHARE_SHEET_OPENED,
      entity_type: 'listing',
      entity_id: listingId,
      properties: { source: OWNER_SHARE_SOURCE },
    })
  }

  function openSheet() {
    setOpen(true)
    trackOpen()
  }

  useEffect(() => {
    if (!autoOpen) return
    trackOpen()
    // Drop ?share= so a reload or Back doesn't open it again.
    const here = new URL(window.location.href)
    if (here.searchParams.has('share')) {
      here.searchParams.delete('share')
      window.history.replaceState(null, '', here.toString())
    }
    // Once, on load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <>
      <button
        type="button"
        onClick={openSheet}
        aria-haspopup="dialog"
        className={className}
        data-testid={testId}
      >
        {children}
      </button>
      {url && (
        <ShareSheet
          open={open}
          onOpenChange={setOpen}
          title="Share Your Page"
          description="Post it to your story or feed, or send it to your people."
          caption={ownerCaption({ businessName: listingName, categoryName, cityName })}
          url={url}
          campaign="owner_share"
          businessName={listingName}
          images={{
            story: ownerCardUrl(listingSlug, 'story'),
            feed: ownerCardUrl(listingSlug, 'feed'),
          }}
          analytics={{ entityId: listingId, entityType: 'listing', source: OWNER_SHARE_SOURCE }}
          editableCaption
        />
      )}
    </>
  )
}
