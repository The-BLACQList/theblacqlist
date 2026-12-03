import type { DiscoveryEntity } from '@/types'

/**
 * The X in "Showing X of Y results" (ticket 317): everything on the pages
 * before this one, plus this page's own results. Paid slots spliced in on
 * page 1 are not results, so they do not count. It used to be page × this
 * page's length, which on a short last page said fewer than page 1 had
 * already shown, and with paid slots could say more than were found.
 */
export function showingCount(args: {
  entities: readonly Pick<DiscoveryEntity, 'sponsored_placement_id'>[]
  total: number
  currentPage: number
  pageSize: number
}): number {
  const own = args.entities.filter((e) => !e.sponsored_placement_id).length
  const page = Math.max(1, args.currentPage)
  return Math.min((page - 1) * args.pageSize + own, args.total)
}

/**
 * The grid's page size, here so the client grid need not import
 * lib/listings/query.ts (server only). Pinned equal to LISTINGS_PAGE_SIZE by
 * tests/listings-showing.test.ts.
 */
export const LISTINGS_PAGE_SIZE_DEFAULT = 24
