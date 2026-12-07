import type { MetadataRoute } from 'next'

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://theblacqlist.com'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        // Listing share images live under /api/ (ticket 330). X and LinkedIn
        // obey robots.txt, so with /api/ closed they could not fetch the card.
        allow: ['/', '/api/share-card/'],
        disallow: [
          '/admin/',
          '/dashboard/',
          '/account/',
          '/api/',
          '/auth/',
          // No trailing slash on these four (ticket 330): '/sign-in/' left the
          // page itself, /sign-in, open to crawlers.
          '/onboarding',
          '/sign-in',
          '/sign-up',
          '/verify-email',
          '/claim/',
          // Sample pages (ticket 184; open on production since 206). Never indexed.
          '/example/',
        ],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
  }
}
