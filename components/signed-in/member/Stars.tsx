import { Star } from 'lucide-react'

/**
 * Ticket 419, rule 23: a rating says "4 of 5" in words, so the stars are never
 * the only signal. Filled stars are Ink, empty ones Charcoal outlines.
 */
export function Stars({ rating }: { rating: number }) {
  const n = Math.max(0, Math.min(5, Math.round(rating)))
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap" data-testid="stars">
      <span className="inline-flex items-center gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((i) => (
          <Star
            key={i}
            className={`size-4 ${i <= n ? 'fill-ink text-ink' : 'text-charcoal'}`}
            strokeWidth={1.8}
          />
        ))}
      </span>
      <span className="font-subhead text-sm text-charcoal">
        <span className="sr-only">Rated </span>
        {n} of 5
      </span>
    </span>
  )
}
