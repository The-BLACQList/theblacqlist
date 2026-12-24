import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'

import { createClient } from '@/lib/supabase/server'
import { Container } from '@/components/layout/container'
import { BlogPostCard } from '@/components/editorial/BlogPostCard'
import { EditorialRichTextDisplay } from '@/components/editorial/EditorialRichTextDisplay'
import { EndBand } from '@/components/editorial/EndBand'
import { FeatureArticle } from '@/components/editorial/FeatureArticle'
import { featureArticle, parseBlocks, splitStory } from '@/lib/editorial/blocks'
import { resolveEditorialCover } from '@/lib/editorial/cover'
import { pageOpenGraph, pageTwitter } from '@/lib/seo/share'
import { PHOTO_FOCAL } from '@/lib/design/surfaces'
import { cn } from '@/lib/utils'
import { editorialKind } from '@/lib/editorial/kind'
import { readMinutes } from '@/lib/editorial/readTime'
import { loadLinkedListings, type LinkedListing } from '@/lib/editorial/linkedListings'
import {
  OWNERSHIP_LABEL_META,
  TRUST_TIER_META,
  type TrustTier,
} from '@/lib/constants/listing'
import type { Database } from '@/lib/supabase/types'

// Ticket 117, the BLACQLight article page. Spec:
// docs/blacqlist/design/page-workshop-2026-10-spec.md §3 "Article page changes".

interface Props {
  params: Promise<{ slug: string }>
}

const FEATURED_MAX = 3
const MORE_COUNT = 3

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const supabase = await createClient()
  const { data } = await supabase
    .from('editorial_articles')
    .select('title, meta_description, subtitle, cover_image_path, published_at')
    .eq('slug', slug)
    .eq('status', 'published')
    .single()

  // The root template adds " | The BLACQList". Ticket 330: this added
  // " | The BLACQLight" as well, so the tab read three names.
  if (!data) return { title: 'Article' }

  const description =
    data.meta_description ?? data.subtitle ?? `Read this story on The BLACQLight by The BLACQList.`
  // Its own share card. Without one it inherited the home page's, and a shared
  // story showed (and credited) the home page.
  const share = {
    title: data.title,
    description,
    url: `/blacqlight/${slug}`,
    image: resolveEditorialCover(data.cover_image_path),
    article: { publishedTime: data.published_at },
  }

  return {
    title: data.title,
    description,
    openGraph: pageOpenGraph(share),
    twitter: pageTwitter(share),
  }
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

const pill =
  'inline-flex min-h-[48px] items-center justify-center px-6 rounded-full font-subhead text-[15px] font-semibold transition-colors duration-150'

export default async function ArticleDetailPage({ params }: Props) {
  const { slug } = await params
  const supabase = await createClient()

  const { data: article } = await supabase
    .from('editorial_articles')
    .select('id, title, slug, subtitle, body, author_name, published_at, tags, cover_image_path')
    .eq('slug', slug)
    .eq('status', 'published')
    .single()

  if (!article) notFound()

  const [featured, { data: others }] = await Promise.all([
    loadLinkedListings(supabase, [article.body], FEATURED_MAX),
    supabase
      .from('editorial_articles')
      .select('id, title, slug, subtitle, body, author_name, tags, cover_image_path')
      .eq('status', 'published')
      .neq('id', article.id)
      .order('published_at', { ascending: false })
      .limit(MORE_COUNT),
  ])

  const kind = editorialKind(article.tags)
  const cover = resolveEditorialCover(article.cover_image_path)
  // Ticket 477: a story with a `:::summary` gets the photo-cover layout.
  const feature = featureArticle(splitStory(parseBlocks(article.body)))

  const byline = (
    <p className="font-subhead text-sm text-charcoal-soft">
      By <span className="font-semibold text-brand-black">{article.author_name}</span>
      {article.published_at && (
        <>
          {' · '}
          <time dateTime={article.published_at}>{formatDate(article.published_at)}</time>
        </>
      )}
      {' · '}
      {readMinutes(article.body)} min read
    </p>
  )
  const links = (
    <div className="mt-12 pt-8 border-t border-charcoal/10 flex flex-col sm:flex-row gap-3">
      <Link
        href="/blacqlight"
        className={`${pill} border border-brand-black text-brand-black hover:bg-brand-black hover:text-white`}
      >
        More Stories
      </Link>
      <Link href="/discover" className={`${pill} bg-gold text-brand-black hover:bg-light-gold`}>
        Explore Businesses
      </Link>
    </div>
  )
  const more = others && others.length > 0 && <MoreStories stories={others} />

  if (feature) {
    return (
      <main className="min-h-screen bg-white">
        <FeatureArticle
          article={feature}
          eyebrow={{ label: kind ?? 'The BLACQLight', href: '/blacqlight' }}
          jumpTitle="In This Story"
          title={article.title}
          subtitle={article.subtitle}
          meta={byline}
          cover={cover}
        />
        {(featured.length > 0 || !feature.end) && (
          <Container className="max-w-[720px] pb-12 md:pb-16">
            {featured.length > 0 && <FeaturedInStory listings={featured} />}
            {!feature.end && links}
          </Container>
        )}
        {feature.end && <EndBand end={feature.end} />}
        {more}
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-off-white">
      {/* Header */}
      <section className="bg-pale-lavender">
        <Container className="max-w-[880px] pt-10 md:pt-14 pb-10 md:pb-14 flex flex-col items-center gap-4 text-center">
          <Link
            href="/blacqlight"
            className="self-start inline-flex min-h-[44px] items-center gap-1.5 font-subhead text-sm font-semibold text-charcoal-soft hover:text-amber transition-colors"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            The BLACQLight
          </Link>
          {kind && (
            <p className="font-subhead text-xs font-bold uppercase tracking-[0.14em] text-amber">
              {kind}
            </p>
          )}
          <h1 className="font-headline font-medium text-[clamp(36px,5.5vw,72px)] leading-[1.05] tracking-[-0.01em] text-brand-black text-balance">
            {article.title}
          </h1>
          {article.subtitle && (
            <p className="font-body text-lg md:text-xl leading-relaxed text-charcoal max-w-[56ch]">
              {article.subtitle}
            </p>
          )}
          {byline}
        </Container>
      </section>

      {/* Cover. No caption until there is a column for one (ticket 118). */}
      {cover && (
        <Container className="max-w-[1120px] -mb-2 pt-0">
          <figure className="relative aspect-[16/9] overflow-hidden rounded-[3px] bg-deep-bg">
            <Image
              src={cover}
              alt=""
              fill
              priority
              sizes="(min-width: 1120px) 1120px, 100vw"
              className={cn('object-cover', PHOTO_FOCAL[cover])}
            />
          </figure>
        </Container>
      )}

      {/* Body */}
      <section className="bg-off-white">
        <Container className="max-w-[720px] py-12 md:py-16">
          {article.body ? (
            <EditorialRichTextDisplay body={article.body} variant="story" />
          ) : (
            <p className="font-body text-sm text-charcoal-soft text-center py-8">
              Article content coming soon.
            </p>
          )}

          {featured.length > 0 && <FeaturedInStory listings={featured} />}

          {links}
        </Container>
      </section>

      {more}
    </main>
  )
}

type Story = Pick<
  Database['public']['Tables']['editorial_articles']['Row'],
  'id' | 'title' | 'slug' | 'subtitle' | 'body' | 'author_name' | 'tags' | 'cover_image_path'
>

function MoreStories({ stories }: { stories: Story[] }) {
  return (
    <section className="bg-white" aria-labelledby="more-heading">
      <Container className="py-14 md:py-20 flex flex-col gap-8">
        <h2
          id="more-heading"
          className="font-headline font-medium text-[28px] md:text-[36px] leading-[1.1] text-ink"
        >
          More Stories
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {stories.map((a) => (
            <BlogPostCard
              key={a.id}
              title={a.title}
              slug={a.slug}
              subtitle={a.subtitle}
              authorName={a.author_name}
              headingLevel="h3"
              kind={editorialKind(a.tags)}
              readMinutes={readMinutes(a.body)}
              coverSrc={resolveEditorialCover(a.cover_image_path)}
            />
          ))}
        </div>
      </Container>
    </section>
  )
}

function tierLabel(tier: string): string {
  return TRUST_TIER_META[tier as TrustTier]?.label ?? tier
}

/** Only Ally is named; Black-owned is the default and goes unsaid (2026-10-16). */
function allySuffix(label: string): string {
  return label === 'ally' ? ` · ${OWNERSHIP_LABEL_META.ally.label}` : ''
}

/** One card per published listing the story links to (max 3). */
function FeaturedInStory({ listings }: { listings: LinkedListing[] }) {
  return (
    <section className="mt-12 flex flex-col gap-4" aria-labelledby="featured-heading">
      <h2
        id="featured-heading"
        className="font-subhead text-xs font-bold uppercase tracking-[0.14em] text-amber"
      >
        Featured in This Story
      </h2>
      <ul className="flex flex-col gap-4 list-none m-0 p-0">
        {listings.map((l) => (
          <li
            key={l.id}
            className="flex flex-col gap-4 rounded-[3px] bg-deep-bg p-6 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex flex-col gap-1">
              <p className="font-headline text-[22px] leading-tight text-off-white">{l.name}</p>
              {(l.category || l.city) && (
                <p className="font-body text-sm text-ink-soft">
                  {[l.category, l.city].filter(Boolean).join(' · ')}
                </p>
              )}
              <p className="font-subhead text-xs font-semibold uppercase tracking-[0.1em] text-gold">
                {tierLabel(l.trustTier)}
                {allySuffix(l.ownershipLabel)}
              </p>
            </div>
            <Link
              href={l.href}
              className={`${pill} shrink-0 bg-gold text-brand-black hover:bg-light-gold`}
              aria-label={`Visit ${l.name}'s page`}
            >
              Visit Their Page
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
