import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

import { creatorsPointerLabel } from '@/lib/listings/creatorsPointer'
import { tabHref } from '@/lib/listings/tabHref'

/**
 * "9 Matches in Creators →" on the Businesses tab (ticket 326). Photographers,
 * designers, artists, musicians and dancers are on Creators only, so a
 * Businesses search that also matches them says where they are. Nothing
 * shows at 0 or with no search words.
 */
export function CreatorsPointer({
  count,
  basePath,
  params,
}: {
  count: number
  basePath: string
  params: Readonly<Record<string, string | string[] | undefined>>
}) {
  if (count < 1 || !params.q) return null
  return (
    <p className="mb-3">
      <Link
        href={tabHref(basePath, 'creators', params)}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-sm font-subhead text-sm font-semibold text-brand-black underline decoration-amber decoration-2 underline-offset-4 hover:text-charcoal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
        data-testid="creators-pointer"
      >
        {creatorsPointerLabel(count)}
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </p>
  )
}
