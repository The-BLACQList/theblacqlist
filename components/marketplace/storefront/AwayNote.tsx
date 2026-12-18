import { STOREFRONT_COPY as COPY } from './copy'

// Founder pick 2026-12-18 (Vacation Mode workshop, look C, "A Note From the
// Owner"): the away note reads as a printed card in the owner's own words,
// with a hard black shadow, in place of the tinted box with a palm icon.
// Shared by the storefront and the product page's away view.

export function AwayNote({
  shopName,
  note,
  testId,
  footer = true,
  className = '',
}: {
  shopName: string
  note: string
  testId: string
  /** The Away Right Now chip and buying line. The product page has its own heading. */
  footer?: boolean
  className?: string
}) {
  return (
    <section
      role="status"
      aria-label={COPY.awayTitle}
      data-testid={testId}
      className={`mr-1.5 rounded-md border-2 border-ground bg-white p-5 shadow-[6px_6px_0_var(--color-ground)] md:flex md:items-end md:justify-between md:gap-8 md:p-7 ${className}`}
    >
      <div className="min-w-0">
        <p className="font-subhead text-xs font-semibold uppercase tracking-[0.12em] text-charcoal-soft">{COPY.awayFrom(shopName)}</p>
        <p className="mt-2.5 text-pretty font-headline text-2xl leading-snug text-brand-black md:text-3xl">{note}</p>
      </div>
      {footer && (
        <div className="mt-4 flex items-center gap-2.5 border-t border-hairline pt-3 md:mt-0 md:shrink-0 md:flex-col md:items-end md:gap-2 md:border-t-0 md:pt-0">
          <span className="whitespace-nowrap rounded bg-amber-gold px-2.5 py-1.5 font-subhead text-[11px] font-bold uppercase tracking-[0.08em] text-ground">
            {COPY.awayChip}
          </span>
          <span className="font-body text-[13px] text-charcoal-soft">{COPY.awayBuy}</span>
        </div>
      )}
    </section>
  )
}
