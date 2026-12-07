// =============================================================================
// Shares and titles (ticket 330)
// =============================================================================
// Three things seen on a Preview build before launch:
//   1. Titles said the brand twice: "About | The BLACQList | The BLACQList".
//      The root template adds the suffix, and 60-odd titles carried it too.
//   2. The founder letter shared as the home page. The root openGraph set
//      og:url to the home page, and every page without its own inherited it.
//   3. robots.txt closed /api/, which holds the listing share images, and
//      '/sign-in/' left /sign-in itself open to crawlers.
// =============================================================================

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

import { describe, it, expect } from 'vitest'

import { DEFAULT_OG_IMAGE, SITE_NAME, pageOpenGraph, pageTwitter } from '@/lib/seo/share'

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8')

function routeFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...routeFiles(full))
    else if (/^(page|layout)\.tsx?$/.test(name)) out.push(relative(process.cwd(), full))
  }
  return out
}

describe('titles say the brand once', () => {
  // The root template does not apply to the page in its own folder, so the
  // home page keeps its brand. Admin has its own template.
  const EXEMPT = new Set(['app/page.tsx', 'app/layout.tsx'])
  const files = routeFiles(join(process.cwd(), 'app')).filter(
    (f) => !EXEMPT.has(f) && !f.startsWith('app/admin/')
  )

  it('finds the route files', () => {
    expect(files.length).toBeGreaterThan(50)
  })

  it('no page title ends in "| The BLACQList"', () => {
    const offenders = files.filter((f) =>
      /(title:\s*|const title = )['`][^'`\n]*\| The BLACQList( Marketplace)?['`]/.test(read(f))
    )
    expect(offenders).toEqual([])
  })

  it('no story title adds "| The BLACQLight" on top of the template', () => {
    expect(read('app/(public)/blacqlight/[slug]/page.tsx')).not.toMatch(/\| The BLACQLight['`]/)
  })
})

describe('share cards', () => {
  it('the root openGraph has no url, so no page inherits the home page', () => {
    const layout = read('app/layout.tsx')
    const og = layout.slice(layout.indexOf('openGraph: {'), layout.indexOf('twitter: {'))
    expect(og).toContain("siteName: 'The BLACQList'")
    expect(og).not.toMatch(/^\s*url:/m)
  })

  it('the home page sets its own url', () => {
    expect(read('app/page.tsx')).toMatch(/openGraph: pageOpenGraph\(\{[\s\S]*?url: '\/'/)
  })

  it.each([
    ['app/(public)/blacqlight/[slug]/page.tsx', '/blacqlight/${slug}'],
    ['app/(public)/guides/[slug]/page.tsx', '/guides/${slug}'],
    ['app/(public)/collections/[slug]/page.tsx', '/collections/${slug}'],
  ])('%s shares as itself', (file, url) => {
    const src = read(file)
    expect(src).toContain(`url: \`${url}\``)
    expect(src).toContain('openGraph: pageOpenGraph(share)')
    expect(src).toContain('twitter: pageTwitter(share)')
    expect(src).toContain('image: resolveEditorialCover(data.cover_image_path)')
  })

  it('pageOpenGraph keeps the site name and the default card', () => {
    const og = pageOpenGraph({ title: 'Atlanta', description: 'd', url: '/discover/atlanta' })
    expect(og).toMatchObject({
      type: 'website',
      siteName: SITE_NAME,
      title: 'Atlanta',
      url: '/discover/atlanta',
      images: [DEFAULT_OG_IMAGE],
    })
  })

  it('pageOpenGraph uses a cover and marks a story as an article', () => {
    const og = pageOpenGraph({
      title: 'The List I Could Not Find',
      description: 'd',
      url: '/blacqlight/the-list-i-could-not-find',
      image: '/images/editorial/letter.webp',
      article: { publishedTime: '2026-11-28T12:00:00Z' },
    })
    expect(og).toMatchObject({
      type: 'article',
      publishedTime: '2026-11-28T12:00:00Z',
      images: [{ url: '/images/editorial/letter.webp', alt: 'The List I Could Not Find' }],
    })
  })

  it('pageTwitter is a large card with the same image', () => {
    const tw = pageTwitter({ title: 't', description: 'd', url: '/x' })
    expect(tw).toMatchObject({
      card: 'summary_large_image',
      title: 't',
      images: [DEFAULT_OG_IMAGE],
    })
  })
})

describe('robots.txt', () => {
  it('opens the share images and closes the auth pages themselves', async () => {
    const { default: robots } = await import('@/app/robots')
    const rules = robots().rules
    const rule = Array.isArray(rules) ? rules[0] : rules
    expect(rule?.allow).toContain('/api/share-card/')
    expect(rule?.allow).toContain('/')
    expect(rule?.disallow).toEqual(expect.arrayContaining(['/api/', '/sign-in', '/sign-up']))
    expect(rule?.disallow).not.toContain('/sign-in/')
  })
})
