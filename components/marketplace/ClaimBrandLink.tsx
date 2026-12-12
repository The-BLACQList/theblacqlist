import Link from 'next/link'

// Ticket 212: the quiet "Is This Your Brand? Claim It" link. Its home is the
// 217 directory product page; until 217 is built, nothing renders it.
// Hidden once the brand has an owner. Signed out, /claim/... sends the person
// to sign in and back (proxy.ts AUTH_REQUIRED_PREFIXES).

export function brandClaimHref(slug: string): string {
  return `/claim/brand/${encodeURIComponent(slug)}`
}

export function ClaimBrandLink({ slug, claimed }: { slug: string; claimed: boolean }) {
  if (claimed) return null
  return (
    <p className="font-body text-xs text-charcoal-soft">
      Is This Your Brand?{' '}
      <Link
        href={brandClaimHref(slug)}
        className="font-semibold text-amber hover:text-light-gold underline underline-offset-2"
      >
        Claim It
      </Link>
    </p>
  )
}
