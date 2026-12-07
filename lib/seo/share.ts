// =============================================================================
// Share tags for one page (ticket 330)
// =============================================================================
// Next.js does not deep-merge openGraph or twitter. When a page sets its own
// openGraph, the root layout's object is replaced whole, so the page loses the
// site name and the default image unless it sets them again. The city pages
// did exactly that and shared with no picture.
//
// The root layout also set og:url to the home page, and every page without its
// own openGraph inherited it. The founder letter shared on Facebook and
// LinkedIn as the home page, with the home page's title.
//
// So the root no longer sets a url, and a page that wants its own share card
// builds it here: site name, title, description, its own url, and an image
// (its cover, or the default card).
// =============================================================================

import type { Metadata } from 'next'

export const SITE_NAME = 'The BLACQList'

/** The default share card, in public/. 1200×630. */
export const DEFAULT_OG_IMAGE = {
  url: '/og-default.png',
  width: 1200,
  height: 630,
  alt: 'The BLACQList',
}

export interface PageShare {
  title: string
  description: string
  /** Path or absolute URL. A path resolves against the root metadataBase. */
  url: string
  /** A cover to use instead of the default card. */
  image?: string | null
  /** Stories are articles; everything else is a website. */
  article?: { publishedTime?: string | null }
}

function images(share: PageShare) {
  return share.image ? [{ url: share.image, alt: share.title }] : [DEFAULT_OG_IMAGE]
}

/** openGraph for one page, with everything the root object would have given it. */
export function pageOpenGraph(share: PageShare): NonNullable<Metadata['openGraph']> {
  const base = {
    siteName: SITE_NAME,
    title: share.title,
    description: share.description,
    url: share.url,
    images: images(share),
  }
  if (share.article) {
    return {
      ...base,
      type: 'article',
      ...(share.article.publishedTime ? { publishedTime: share.article.publishedTime } : {}),
    }
  }
  return { ...base, type: 'website' }
}

/** The matching X card. */
export function pageTwitter(share: PageShare): NonNullable<Metadata['twitter']> {
  return {
    card: 'summary_large_image',
    title: share.title,
    description: share.description,
    images: images(share),
  }
}
