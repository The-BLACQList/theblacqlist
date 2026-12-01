import Link from 'next/link'

// =============================================================================
// Find a Creative (ticket 300)
// =============================================================================
// Founder rule (2026-12-01): photos that show what a customer is buying must be
// real, and owners who need them should be pointed at the photographers and
// graphic designers already on The BLACQList. Shown under the gallery upload
// (full) and as one soft line next to the banner and post uploads.
//
// Links go to the owner's city when we know it (/discover/[citySlug] takes a
// category), otherwise to the national list.
// =============================================================================

export const CREATIVE_CATEGORIES = [
  { slug: 'photography', label: 'Photographers' },
  { slug: 'graphic-design', label: 'Graphic Designers' },
] as const

export function creativeHref(category: string, citySlug?: string | null): string {
  const q = `?category=${encodeURIComponent(category)}`
  return citySlug ? `/discover/${encodeURIComponent(citySlug)}${q}` : `/discover${q}`
}

interface Props {
  citySlug?: string | null
  /** One quiet line instead of the boxed note. */
  soft?: boolean
  className?: string
}

export function FindACreative({ citySlug, soft = false, className = '' }: Props) {
  const [photo, design] = CREATIVE_CATEGORIES
  const links = (
    <>
      <Link
        href={creativeHref(photo.slug, citySlug)}
        className="underline underline-offset-2 hover:text-brand-black"
      >
        {photo.label}
      </Link>{' '}
      and{' '}
      <Link
        href={creativeHref(design.slug, citySlug)}
        className="underline underline-offset-2 hover:text-brand-black"
      >
        {design.label}
      </Link>
    </>
  )

  if (soft) {
    return (
      <p className={`font-body text-xs text-charcoal-soft ${className}`} data-find-a-creative="soft">
        Need a real photo or a designer? Find {links} on The BLACQList.
      </p>
    )
  }

  return (
    <div
      className={`rounded-lg border border-charcoal/10 bg-charcoal/[0.03] px-3 py-2.5 ${className}`}
      data-find-a-creative="full"
    >
      <p className="font-subhead text-sm font-semibold text-brand-black">Need Real Photos or a Designer?</p>
      <p className="font-body text-xs text-charcoal-soft mt-0.5">
        Find {links} on The BLACQList.
      </p>
    </div>
  )
}
