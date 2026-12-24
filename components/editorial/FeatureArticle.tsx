import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { Inline, InlineLines } from '@/components/editorial/Inline'
import { JumpLinks, PinnedJumpLinks } from '@/components/editorial/JumpLinks'
import { LayoutMark, QuoteStars, type Mark } from '@/components/editorial/LayoutMarks'
import {
  starCount,
  type ArticleSection,
  type Block,
  type FeatureArticle as Article,
} from '@/lib/editorial/blocks'
import { coverAlt, wideFocal } from '@/lib/editorial/photos'
import { cn } from '@/lib/utils'

// The photo-cover layout, "Magazine-Led Blend" (ticket 477, board v3.1). On for
// any guide or BLACQLight story whose body has a `:::summary`.

const PANEL = 'mx-auto w-[calc(100%-24px)] max-w-[1040px] px-2 md:px-8 lg:px-16'

/** Marks that stay inside the text column. */
function isNarrow(b: Block): boolean {
  switch (b.type) {
    case 'photos':
    case 'pull':
    case 'questions':
    case 'columns':
    case 'screen':
      return false
    case 'compare':
      return b.sides.length === 1
    default:
      return true
  }
}

type Run = { narrow: true; blocks: Block[] } | { narrow: false; block: Mark }

/** Runs of text blocks, broken by the marks that go wider than the text. */
function runs(blocks: Block[]): Run[] {
  const out: Run[] = []
  for (const block of blocks) {
    const last = out.at(-1)
    if (!isNarrow(block)) out.push({ narrow: false, block: block as Mark })
    else if (last?.narrow) last.blocks.push(block)
    else out.push({ narrow: true, blocks: [block] })
  }
  return out
}

function Quote({ lines }: { lines: string[] }) {
  const stars = starCount(lines[0])
  const words = stars ? lines.slice(1) : lines
  return (
    <figure className="lg:grid lg:grid-cols-[52px_minmax(0,1fr)] lg:gap-2">
      <span
        aria-hidden="true"
        className="block h-7 font-headline text-[56px] leading-[.6] text-amber lg:h-auto lg:text-[72px] lg:leading-[.9]"
      >
        “
      </span>
      <div className="mt-2 flex flex-col gap-2 lg:mt-0 lg:gap-2.5">
        {stars && <QuoteStars count={stars} />}
        <blockquote className="font-headline text-xl leading-[1.4] lg:text-[22px] lg:leading-[1.4]">
          <InlineLines lines={words} />
        </blockquote>
      </div>
    </figure>
  )
}

const DROP_CAP =
  'first-letter:float-left first-letter:mr-2 first-letter:mt-1.5 first-letter:font-headline first-letter:text-[68px] first-letter:font-medium first-letter:leading-[.78] first-letter:text-amber lg:first-letter:mr-2.5 lg:first-letter:mt-2 lg:first-letter:text-[92px]'

function TextBlock({ block, dropCap }: { block: Block; dropCap: boolean }) {
  switch (block.type) {
    case 'h2': // a guide section has its own heading, so one in its text is a step down
    case 'h3':
      return (
        <h3 className="mt-2 font-headline text-xl font-medium leading-[1.3] tracking-[.02em] lg:mt-3 lg:leading-[1.3]">
          {block.text}
        </h3>
      )
    case 'quote':
      return <Quote lines={block.lines} />
    case 'list':
      return (
        <ul className="list-disc space-y-2 pl-6 marker:text-amber">
          {block.items.map((item, i) => (
            <li key={i}>
              <Inline text={item} />
            </li>
          ))}
        </ul>
      )
    case 'para':
      return (
        <p className={dropCap ? DROP_CAP : undefined}>
          <InlineLines lines={block.lines} />
        </p>
      )
    case 'space':
      return <div aria-hidden="true" className="lg:h-1" />
    default:
      return <LayoutMark block={block} />
  }
}

function Section({
  section,
  first,
  afterPhoto,
}: {
  section: ArticleSection
  first: boolean
  /** The section before ended on a photo, whose own margin is the gap. */
  afterPhoto: boolean
}) {
  const opening = first ? section.blocks.find((b) => b.type === 'para') : undefined
  const parts = runs(section.blocks)
  // The heading belongs to the first run of text, so both share one column.
  const lead = parts[0]?.narrow ? parts[0].blocks : []
  const rest = parts[0]?.narrow ? parts.slice(1) : parts
  const column = (blocks: Block[], heading: string | null, key?: number) => (
    <div
      key={key}
      className="mx-auto flex w-full max-w-[720px] flex-col gap-4 px-5 lg:gap-5"
    >
      {heading !== null && (
        <h2 className="font-headline text-[26px] font-medium leading-[1.2] tracking-[.02em] text-ink lg:text-[30px] lg:leading-[1.2]">
          {heading}
        </h2>
      )}
      {blocks.map((b, i) => (
        <TextBlock key={i} block={b} dropCap={b === opening} />
      ))}
    </div>
  )
  return (
    <section
      id={section.id}
      className={cn(
        'scroll-mt-20 lg:scroll-mt-32',
        first ? 'mt-7 lg:mt-12' : !afterPhoto && 'mt-10 lg:mt-[72px]'
      )}
    >
      {(section.heading !== null || lead.length > 0) && column(lead, section.heading)}
      {rest.map((r, i) =>
        r.narrow ? column(r.blocks, null, i) : <LayoutMark key={i} block={r.block} />
      )}
    </section>
  )
}

export function FeatureArticle({
  article,
  eyebrow,
  jumpTitle,
  title,
  subtitle,
  meta,
  cover,
}: {
  article: Article
  eyebrow: { label: string; href: string }
  jumpTitle: string
  title: string
  subtitle: string | null
  meta?: ReactNode
  cover: string | null
}) {
  const links = article.sections.flatMap((s) => (s.label ? [{ id: s.id, label: s.label }] : []))
  return (
    <article className="bg-white font-body text-base leading-[1.6] text-ink lg:text-lg lg:leading-[1.6]">
      {cover && (
        <div className="relative aspect-[3/2] max-h-[720px] w-full overflow-hidden bg-hairline md:aspect-[2.25/1]">
          <Image
            src={cover}
            alt={coverAlt(cover)}
            fill
            priority
            sizes="100vw"
            className={cn('object-cover', wideFocal(cover))}
          />
        </div>
      )}
      <header
        className={cn(
          PANEL,
          'relative flex flex-col gap-2.5 bg-white pb-1 pt-[18px] md:pt-8 lg:gap-4 lg:pb-0 lg:pt-12',
          cover && '-mt-10 lg:-mt-12'
        )}
      >
        <Link
          href={eyebrow.href}
          className="relative self-start text-[13px] font-semibold uppercase leading-[1.4] tracking-[.08em] text-amber transition-colors after:absolute after:-inset-x-2 after:-inset-y-3.5 hover:text-ink"
        >
          {eyebrow.label}
        </Link>
        <h1 className="font-headline text-[32px] font-medium leading-[1.1] tracking-[.02em] text-ink md:text-[44px] md:leading-[1.1] lg:text-[56px] lg:leading-[1.1]">
          {title}
        </h1>
        {subtitle && (
          <p className="text-[17px] leading-normal text-charcoal lg:text-[21px] lg:leading-normal">
            {subtitle}
          </p>
        )}
        {meta}
      </header>

      <div className={cn(PANEL, 'mt-6 lg:mt-9')}>
        <ol
          aria-label="Key Takeaways"
          className="list-none border-t-2 border-ink md:grid md:grid-cols-3 md:border-b md:border-b-hairline"
        >
          {article.summary.map((t, i) => (
            <li
              key={i}
              className="grid grid-cols-[34px_minmax(0,1fr)] items-baseline border-b border-hairline py-3 text-ink md:flex md:flex-col md:items-start md:gap-1.5 md:border-b-0 md:pb-5 md:pr-[22px] md:pt-[18px]"
            >
              <span
                aria-hidden="true"
                className="font-headline text-xl font-medium leading-none md:text-[28px] md:leading-none"
              >
                {String(i + 1).padStart(2, '0')}
              </span>
              <span className="font-headline text-[17px] leading-[1.3] lg:text-xl lg:leading-[1.3]">
                <Inline text={t} />
              </span>
            </li>
          ))}
        </ol>
        {links.length > 1 && <JumpLinks title={jumpTitle} links={links} />}
      </div>

      <div className="pb-10 lg:pb-[72px]">
        {links.length > 1 && <PinnedJumpLinks title={jumpTitle} links={links} />}
        {article.sections.map((s, i) => (
          <Section
            key={s.id}
            section={s}
            first={i === 0}
            afterPhoto={article.sections[i - 1]?.blocks.at(-1)?.type === 'photos'}
          />
        ))}
      </div>
    </article>
  )
}
