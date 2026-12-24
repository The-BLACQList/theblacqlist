import { InlineLines, Inline } from '@/components/editorial/Inline'
import { LayoutMark } from '@/components/editorial/LayoutMarks'
import { parseBlocks } from '@/lib/editorial/blocks'

interface Props {
  body: string
  className?: string
  /**
   * `story` is the BLACQLight article measure: a drop cap on the first
   * paragraph and the pull quote set between amber rules. `guide` is a guide
   * without the photo-cover layout. Both use the Long-Read Body, 18/1.6 from
   * 1024px and 16/1.6 below (ticket 477). Collections keep the default.
   */
  variant?: 'default' | 'guide' | 'story'
}

const LONG_READ = 'text-base lg:text-lg leading-[1.6] lg:leading-[1.6]'

const STYLE = {
  default: {
    gap: 'space-y-4',
    text: 'text-base leading-relaxed',
    h2: 'text-xl mt-8',
    h3: 'text-lg mt-6',
  },
  guide: {
    gap: 'space-y-4 lg:space-y-5',
    text: LONG_READ,
    h2: 'text-[24px] leading-tight mt-10',
    h3: 'text-[20px] mt-8',
  },
  story: {
    gap: 'space-y-6',
    text: LONG_READ,
    h2: 'text-[28px] leading-tight mt-10',
    h3: 'text-[22px] mt-8',
  },
} as const

export function EditorialRichTextDisplay({ body, className = '', variant = 'default' }: Props) {
  const blocks = parseBlocks(body)
  if (blocks.length === 0) return null

  const story = variant === 'story'
  const style = STYLE[variant]
  const firstParagraph = blocks.findIndex((b) => b.type === 'para')

  return (
    <div className={`${style.gap} ${className}`}>
      {blocks.map((block, i) => {
        switch (block.type) {
          case 'h3':
            return (
              <h3 key={i} className={`font-headline text-brand-black ${style.h3}`}>
                {block.text}
              </h3>
            )
          case 'h2':
            return (
              <h2 key={i} className={`font-headline text-brand-black ${style.h2}`}>
                {block.text}
              </h2>
            )
          case 'quote':
            return (
              <blockquote
                key={i}
                className={
                  story
                    ? 'my-10 border-y border-amber/60 py-8 font-headline text-[24px] md:text-[30px] leading-snug text-brand-black text-balance'
                    : 'border-l-4 border-amber-gold/40 pl-4 italic font-body text-base text-charcoal-soft leading-relaxed'
                }
              >
                <InlineLines lines={block.lines} />
              </blockquote>
            )
          case 'list':
            return (
              <ul
                key={i}
                className={`list-disc pl-6 space-y-2 font-body text-charcoal marker:text-amber ${style.text}`}
              >
                {block.items.map((item, j) => (
                  <li key={j}>
                    <Inline text={item} />
                  </li>
                ))}
              </ul>
            )
          case 'para': {
            const dropCap =
              story && i === firstParagraph
                ? 'first-letter:float-left first-letter:mr-2 first-letter:font-headline first-letter:text-[64px] first-letter:leading-[0.9] first-letter:text-amber'
                : ''
            return (
              <p key={i} className={`font-body text-charcoal ${style.text} ${dropCap}`}>
                <InlineLines lines={block.lines} />
              </p>
            )
          }
          default:
            // A guide shows its end mark as the page's end band instead.
            if (block.type === 'end' && variant === 'guide') return null
            return <LayoutMark key={i} block={block} inColumn />
        }
      })}
    </div>
  )
}
