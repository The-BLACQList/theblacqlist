import Image from 'next/image'
import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'

import { Inline } from '@/components/editorial/Inline'
import type { Block, CompareSide, Photo } from '@/lib/editorial/blocks'
import { SCREEN_SIZE, wideFocal } from '@/lib/editorial/photos'
import { cn } from '@/lib/utils'

// The layout marks of a guide or story (ticket 477, board v3.1). In the
// photo-cover layout each wide mark sets its own width between the text
// columns. `inColumn` is for a body without that layout: the same marks,
// stacked at the width of the text.

export type Mark = Exclude<Block, { type: 'h2' | 'h3' | 'quote' | 'list' | 'para' }>

const CAPTION = 'font-body text-sm leading-normal text-charcoal'
const LABEL = 'font-body text-base font-semibold leading-snug'
const QUOTE = 'font-headline text-xl lg:text-[22px] leading-[1.4] lg:leading-[1.4]'
const H3 = 'font-headline font-medium tracking-[.02em] leading-[1.3]'
export const TEXT_LINK =
  'inline-flex min-h-[44px] items-center font-body text-base font-semibold text-amber underline underline-offset-[3px] hover:text-ink transition-colors'

/** A centered strip up to `max` wide, or the text column's own width. */
function Wide({
  max,
  inColumn,
  className,
  children,
}: {
  max: string
  inColumn: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn(inColumn ? 'my-8' : cn('mx-auto w-full px-5', max), className)}>
      {children}
    </div>
  )
}

const STAR =
  'M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9z'

export function QuoteStars({ count }: { count: number }) {
  return (
    <span role="img" aria-label={`${count} out of 5 stars`} className="flex gap-[3px]">
      {[1, 2, 3, 4, 5].map((n) => (
        <svg
          key={n}
          viewBox="0 0 24 24"
          aria-hidden="true"
          strokeWidth={1.5}
          strokeLinejoin="round"
          className={cn(
            'size-4 lg:size-[18px]',
            n <= count ? 'fill-amber stroke-amber' : 'fill-none stroke-[#85838a]'
          )}
        >
          <path d={STAR} />
        </svg>
      ))}
    </span>
  )
}

function PhotoBreak({ photo, inColumn }: { photo: Photo; inColumn: boolean }) {
  return (
    <figure className={inColumn ? 'my-8' : 'my-8 lg:my-14'}>
      <div
        className={cn(
          'relative aspect-[3/2] w-full overflow-hidden bg-hairline',
          !inColumn && 'max-h-[720px] md:aspect-[2.25/1]'
        )}
      >
        <Image
          src={photo.src}
          alt={photo.alt}
          fill
          sizes={inColumn ? '(min-width: 752px) 720px, 100vw' : '100vw'}
          className={cn('object-cover', !inColumn && wideFocal(photo.src))}
        />
      </div>
      {photo.caption && (
        <figcaption
          className={cn(CAPTION, 'mt-2 lg:mt-2.5', !inColumn && 'mx-auto max-w-[1080px] px-5')}
        >
          {photo.caption}
        </figcaption>
      )}
    </figure>
  )
}

function PhotoPair({ photos, inColumn }: { photos: Photo[]; inColumn: boolean }) {
  return (
    <div
      className={cn(
        'grid gap-4',
        inColumn
          ? 'my-8 sm:grid-cols-2'
          : 'my-6 md:mx-auto md:w-full md:max-w-[1280px] md:grid-cols-2 md:px-5 lg:my-10'
      )}
    >
      {photos.map((p) => (
        <figure key={p.src}>
          <div className="relative aspect-[3/2] w-full overflow-hidden bg-hairline">
            <Image
              src={p.src}
              alt={p.alt}
              fill
              sizes="(min-width: 1280px) 612px, (min-width: 768px) 50vw, 100vw"
              className="object-cover"
            />
          </div>
          {p.caption && (
            <figcaption className={cn(CAPTION, 'mt-2 lg:mt-2.5', !inColumn && 'px-5 md:px-0')}>
              {p.caption}
            </figcaption>
          )}
        </figure>
      ))}
    </div>
  )
}

function Side({ side, quiet }: { side: CompareSide; quiet: boolean }) {
  return (
    <div className="flex flex-col gap-2 lg:gap-2.5">
      {side.lead && (
        <p className="mb-1 text-ink">
          <Inline text={side.lead} />
        </p>
      )}
      <p className={cn(LABEL, quiet ? 'text-charcoal' : 'text-amber')}>{side.label}</p>
      {side.stars && <QuoteStars count={side.stars} />}
      <blockquote className={cn(QUOTE, quiet ? 'text-charcoal' : 'text-ink')}>
        “<Inline text={side.quote} />”
      </blockquote>
      {side.note && (
        <p className="font-body text-sm leading-normal text-charcoal lg:text-[15px]">
          <Inline text={side.note} />
        </p>
      )}
    </div>
  )
}

function Compare({ sides, inColumn }: { sides: CompareSide[]; inColumn: boolean }) {
  const [first, second] = sides
  if (!first) return null
  if (!second) {
    return (
      <div className="border-t border-hairline pt-3.5 lg:pt-5">
        <Side side={first} quiet={false} />
      </div>
    )
  }
  return (
    <Wide max="max-w-[1080px]" inColumn={inColumn} className={inColumn ? '' : 'my-4 lg:mt-5 lg:mb-7'}>
      <div
        className={cn(
          'grid gap-4 md:border-t md:border-hairline md:pt-6',
          !inColumn && 'md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:gap-8 lg:gap-12'
        )}
      >
        {sides.map((s, i) => (
          <div
            key={i}
            className={cn(
              'border-t border-hairline pt-3.5',
              inColumn ? 'first:md:border-t-0 first:md:pt-0' : 'md:border-t-0 md:pt-0'
            )}
          >
            <Side side={s} quiet={i === 0} />
          </div>
        ))}
      </div>
    </Wide>
  )
}

function Screen({
  block,
  inColumn,
}: {
  block: Extract<Block, { type: 'screen' }>
  inColumn: boolean
}) {
  const { photo, phone, notes, steps, link } = block
  const numbered = notes.length > 0
  const picture = (p: Photo, className: string, sizes: string) => {
    const [width, height] = SCREEN_SIZE[p.src] ?? [1200, 800]
    return (
      <Image
        src={p.src}
        alt={p.alt || photo.alt}
        width={width}
        height={height}
        sizes={sizes}
        className={cn('h-auto w-full border border-hairline', className)}
      />
    )
  }
  return (
    <Wide
      max="max-w-[1080px]"
      inColumn={inColumn}
      className={inColumn ? '' : numbered ? 'my-8 lg:my-[72px]' : 'my-6 lg:mt-9 lg:mb-8'}
    >
      <div
        className={cn(
          'grid items-start gap-5',
          !inColumn &&
            (numbered
              ? 'lg:grid-cols-[480px_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[440px_minmax(0,1fr)] xl:gap-14'
              : 'lg:grid-cols-[minmax(0,600px)_minmax(0,1fr)] lg:gap-12')
        )}
      >
        <figure
          className={cn(
            // Room for the numbers, which sit outside the picture's left edge.
            numbered ? 'md:max-w-[480px] md:pl-10' : 'md:max-w-[600px]',
            numbered && !inColumn && 'xl:max-w-none xl:pl-0'
          )}
        >
          <div className="relative">
            {picture(photo, phone ? 'hidden md:block' : '', '(min-width: 768px) 600px, 100vw')}
            {phone && picture(phone, 'md:hidden', '100vw')}
            {notes.map((n, i) => (
              <span
                key={i}
                aria-hidden="true"
                style={{ '--top': `${n.top}%`, '--phone': `${n.phoneTop}%` } as CSSProperties}
                className="absolute right-1.5 top-[var(--phone)] flex size-[26px] items-center justify-center rounded-full bg-amber font-body text-sm font-semibold leading-none text-white md:-left-10 md:right-auto md:top-[var(--top)] md:size-[30px] md:text-[15px]"
              >
                {i + 1}
              </span>
            ))}
          </div>
          {photo.caption && (
            <figcaption className={cn(CAPTION, 'mt-2.5')}>{photo.caption}</figcaption>
          )}
        </figure>
        {numbered && (
          <div className="flex flex-col gap-4 lg:gap-5 lg:pt-1">
            <ol className="flex list-none flex-col gap-4 lg:gap-5">
              {notes.map((n, i) => (
                <li
                  key={i}
                  className="grid grid-cols-[30px_minmax(0,1fr)] gap-2.5 border-t border-hairline pt-3 lg:grid-cols-[40px_minmax(0,1fr)] lg:gap-3.5 lg:pt-3.5"
                >
                  <span
                    aria-hidden="true"
                    className="font-headline text-2xl font-medium leading-[1.1] text-amber lg:text-[28px] lg:leading-[1.1]"
                  >
                    {i + 1}
                  </span>
                  <div>
                    <h3 className={cn(H3, 'text-lg leading-[1.3] text-ink lg:text-xl lg:leading-[1.3]')}>
                      {n.title}
                    </h3>
                    <p className="mt-1 font-body text-[15px] leading-[1.55] text-charcoal lg:text-base lg:leading-[1.55]">
                      <Inline text={n.text} />
                    </p>
                  </div>
                </li>
              ))}
            </ol>
            {link && (
              <Link href={link.href} className={cn(TEXT_LINK, 'self-start')}>
                {link.label}
              </Link>
            )}
          </div>
        )}
        {steps.length > 0 && (
          <ul className="list-none border-t-2 border-amber">
            {steps.map((s, i) => (
              <li
                key={i}
                className="border-b border-hairline py-3 font-headline text-[19px] font-medium leading-[1.3] text-ink lg:py-4 lg:text-[22px]"
              >
                <Inline text={s} />
              </li>
            ))}
          </ul>
        )}
      </div>
      {!numbered && link && (
        <Link href={link.href} className={TEXT_LINK}>
          {link.label}
        </Link>
      )}
    </Wide>
  )
}

export function LayoutMark({ block, inColumn = false }: { block: Mark; inColumn?: boolean }) {
  switch (block.type) {
    case 'photos':
      return block.photos.length === 1 && block.photos[0] ? (
        <PhotoBreak photo={block.photos[0]} inColumn={inColumn} />
      ) : (
        <PhotoPair photos={block.photos} inColumn={inColumn} />
      )
    case 'compare':
      return <Compare sides={block.sides} inColumn={inColumn} />
    case 'screen':
      return <Screen block={block} inColumn={inColumn} />
    case 'tip':
      return (
        <aside className="mt-2 flex flex-col gap-1.5 border-l-4 border-amber py-1 pl-[18px] lg:gap-2 lg:pl-[26px]">
          <p className={cn(LABEL, 'text-amber')}>{block.label}</p>
          <p className="font-headline text-[21px] leading-[1.35] text-ink lg:text-2xl lg:leading-[1.35]">
            <Inline text={block.text} />
          </p>
        </aside>
      )
    case 'pull':
      return (
        <Wide
          max="max-w-[720px]"
          inColumn={inColumn}
          className={inColumn ? '' : 'my-8 lg:my-14'}
        >
          <figure className={cn('relative', !inColumn && 'xl:w-[860px]')}>
            <span
              aria-hidden="true"
              className={cn(
                'block h-[38px] font-headline text-[80px] leading-[.6] text-amber',
                !inColumn &&
                  'lg:absolute lg:-left-[92px] lg:-top-2 lg:h-auto lg:text-[140px] lg:leading-[.8]'
              )}
            >
              “
            </span>
            <blockquote
              className={cn(
                'mt-1.5 font-headline text-[32px] font-medium leading-[1.15] text-ink',
                !inColumn && 'lg:mt-0 lg:text-[44px] lg:leading-[1.15] xl:text-[52px] xl:leading-[1.15]'
              )}
            >
              <Inline text={block.text} />
            </blockquote>
          </figure>
        </Wide>
      )
    case 'questions':
      return (
        <Wide max="max-w-[880px]" inColumn={inColumn} className={inColumn ? '' : 'my-3 lg:mt-4 lg:mb-7'}>
          <ul
            className={cn(
              'grid list-none gap-x-10 font-body text-base leading-normal text-ink lg:text-[17px]',
              !inColumn && 'md:grid-cols-2 md:gap-y-3.5'
            )}
          >
            {block.items.map((q, i) => (
              <li
                key={i}
                className="grid grid-cols-[18px_minmax(0,1fr)] gap-2 border-t border-hairline py-2.5 md:pb-0 md:pt-3"
              >
                <span aria-hidden="true" className="font-semibold">
                  ?
                </span>
                <span>
                  <Inline text={q} />
                </span>
              </li>
            ))}
          </ul>
        </Wide>
      )
    case 'lines':
      return (
        <ul className="flex list-none flex-col gap-3 font-headline text-xl leading-[1.35] text-ink lg:gap-[18px] lg:text-2xl lg:leading-[1.35]">
          {block.items.map((l, i) => (
            <li key={i}>
              <Inline text={l} />
            </li>
          ))}
        </ul>
      )
    case 'columns':
      return (
        <Wide max="max-w-[1080px]" inColumn={inColumn} className={inColumn ? '' : 'my-4 lg:mb-7'}>
          <div className={cn('grid gap-6', !inColumn && 'md:grid-cols-2 md:gap-8 lg:gap-14')}>
            {block.columns.map((c, i) => (
              <div
                key={i}
                className={cn(
                  'flex flex-col gap-2.5 border-t-2 pt-3.5 lg:pt-4',
                  i === 0 ? 'border-ink' : 'border-amber'
                )}
              >
                <h3 className={cn(H3, 'text-lg leading-[1.3] text-ink lg:text-xl lg:leading-[1.3]')}>
                  {c.heading}
                </h3>
                <ul className="flex list-none flex-col gap-2.5 font-body text-[15px] leading-normal text-ink lg:text-base">
                  {c.items.map((item, j) => (
                    <li key={j} className="border-b border-hairline pb-2.5">
                      <Inline text={item} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Wide>
      )
    case 'summary':
      return (
        <ul className="my-6 flex list-none flex-col gap-2 border-y border-hairline py-4 font-headline text-lg text-ink">
          {block.items.map((t, i) => (
            <li key={i}>
              <Inline text={t} />
            </li>
          ))}
        </ul>
      )
    case 'end':
      return (
        <p className="mt-8">
          <span className="block font-headline text-2xl text-ink">{block.heading}</span>
          <Link href={block.href} className={TEXT_LINK}>
            {block.label}
          </Link>
        </p>
      )
    case 'space':
      return <div aria-hidden="true" className="h-6" />
    case 'jump':
      return null // labels for a layout this body does not use
  }
}
