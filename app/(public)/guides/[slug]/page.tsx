import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import { ArrowLeft, MapPin } from 'lucide-react'

import { createClient } from '@/lib/supabase/server'
import { cn } from '@/lib/utils'
import { PHOTO_FOCAL } from '@/lib/design/surfaces'
import { resolveEditorialCover } from '@/lib/editorial/cover'
import { pageOpenGraph, pageTwitter } from '@/lib/seo/share'
import { guideLabel } from '@/lib/editorial/guide-label'
import { featureArticle, parseBlocks } from '@/lib/editorial/blocks'
import { EditorialRichTextDisplay } from '@/components/editorial/EditorialRichTextDisplay'
import { EndBand } from '@/components/editorial/EndBand'
import { FeatureArticle } from '@/components/editorial/FeatureArticle'

interface Props {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const supabase = await createClient()
  const { data } = await supabase
    .from('guides')
    .select('title, meta_description, description, cover_image_path')
    .eq('slug', slug)
    .eq('status', 'published')
    .single()

  if (!data) return { title: 'Guide' }

  const description =
    data.meta_description ?? data.description ?? `A guide to Black-owned businesses on The BLACQList.`
  // Its own share card (ticket 330), not the home page's.
  const share = {
    title: data.title,
    description,
    url: `/guides/${slug}`,
    image: resolveEditorialCover(data.cover_image_path),
  }

  return {
    title: data.title,
    description,
    openGraph: pageOpenGraph(share),
    twitter: pageTwitter(share),
  }
}

export default async function GuideDetailPage({ params }: Props) {
  const { slug } = await params
  const supabase = await createClient()

  const { data: guide } = await supabase
    .from('guides')
    .select('id, title, slug, subtitle, description, city, published_at, cover_image_path')
    .eq('slug', slug)
    .eq('status', 'published')
    .single()

  if (!guide) notFound()

  const { data: rawSections } = await supabase
    .from('guide_sections')
    .select('id, heading, body, display_order')
    .eq('guide_id', guide.id)
    .order('display_order', { ascending: true })

  const sections = rawSections ?? []
  const cover = resolveEditorialCover(guide.cover_image_path)
  const parts = sections.map((s) => ({ heading: s.heading, blocks: parseBlocks(s.body) }))

  // Ticket 477: a guide with a `:::summary` gets the photo-cover layout.
  const article = featureArticle(parts)
  if (article) {
    return (
      <main>
        <FeatureArticle
          article={article}
          eyebrow={{ label: guide.city ? guideLabel(guide.city) : 'Guides', href: '/guides' }}
          jumpTitle="In This Guide"
          title={guide.title}
          subtitle={guide.subtitle}
          cover={cover}
        />
        <EndBand
          end={article.end ?? undefined}
          back={article.end ? undefined : { href: '/guides', label: 'All Guides' }}
        />
      </main>
    )
  }

  const end = parts.flatMap((p) => p.blocks).find((b) => b.type === 'end')

  function formatDate(iso: string) {
    return new Date(iso).toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    })
  }

  return (
    <main className="min-h-screen bg-pale-lavender">
      {/* Header */}
      <section className="px-4 py-12 md:py-16 max-w-[720px] mx-auto">
        <Link
          href="/guides"
          className="inline-flex items-center gap-1.5 font-subhead text-xs font-semibold text-charcoal-soft hover:text-amber mb-6 transition-colors"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          All Guides
        </Link>

        <div className="flex flex-wrap items-center gap-3 mb-3">
          <p className="font-subhead text-xs font-semibold text-amber uppercase tracking-widest">
            {guideLabel(guide.city)}
          </p>
          {guide.city && (
            <span className="inline-flex items-center gap-1 font-subhead text-xs text-charcoal-soft">
              <MapPin className="size-3" aria-hidden="true" />
              {guide.city}
            </span>
          )}
        </div>

        <h1 className="font-headline text-3xl md:text-4xl text-brand-black leading-tight mb-3">
          {guide.title}
        </h1>
        {guide.subtitle && (
          <p className="font-body text-lg text-charcoal-soft leading-relaxed mb-3">
            {guide.subtitle}
          </p>
        )}
        {guide.published_at && (
          <time dateTime={guide.published_at} className="font-subhead text-xs text-charcoal-faint">
            {formatDate(guide.published_at)}
          </time>
        )}

        {cover && (
          <figure className="relative mt-8 aspect-[16/9] overflow-hidden rounded-[3px] bg-deep-bg">
            <Image
              src={cover}
              alt=""
              fill
              priority
              sizes="(min-width: 752px) 720px, 100vw"
              className={cn('object-cover', PHOTO_FOCAL[cover])}
            />
          </figure>
        )}
      </section>

      {/* Body */}
      <section className="bg-white px-4 py-12">
        <div className="max-w-[720px] mx-auto">
          {guide.description && (
            <p className="font-body text-base lg:text-lg leading-[1.6] lg:leading-[1.6] text-charcoal mb-8">
              {guide.description}
            </p>
          )}

          {sections.length === 0 ? (
            <p className="font-body text-sm text-charcoal-soft py-8 text-center">
              Sections coming soon.
            </p>
          ) : (
            <div className="space-y-10">
              {sections.map((section) => (
                <div key={section.id}>
                  <h2 className="font-headline font-medium text-[26px] lg:text-[30px] leading-[1.2] lg:leading-[1.2] text-brand-black mb-4">
                    {section.heading}
                  </h2>
                  {section.body && <EditorialRichTextDisplay body={section.body} variant="guide" />}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <EndBand end={end} back={{ href: '/guides', label: 'All Guides' }} />
    </main>
  )
}
