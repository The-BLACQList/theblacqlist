// Ticket 389 (My Account round 2): the Your Account tiles, the pure part. The
// lifetime numbers that sat in the stats strip fold into the tiles' lines.

import type { AccountTile } from '@/components/account/forYou/AccountTiles'
import { formatDollars } from '@/lib/spend/personal-spend'

export interface TileInput {
  savedCount: number
  reviewsCount: number
  /** The Collective isn't open yet: receipts and spend say so. */
  collectiveSoon: boolean
  /** null when the receipts read failed. */
  receipts: { count: number; pending: number; totalCents: number } | null
  /** Their newest claim, or null. */
  claim: { pending: boolean; status: string } | null
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function accountTiles(i: TileInput): AccountTile[] {
  const r = i.receipts
  const tiles: AccountTile[] = [
    { href: '/account/saved', title: 'All Saved', meta: i.savedCount ? plural(i.savedCount, 'place', 'places') : 'Nothing saved yet' },
    { href: '/account/activity', title: 'Recently Viewed', meta: 'Places you looked at' },
    { href: '/account/recommended', title: 'Recommended', meta: 'More like what you save' },
    { href: '/account/reviews', title: 'My Reviews', meta: i.reviewsCount ? `${i.reviewsCount} published` : 'Write your first' },
    {
      href: '/account/receipts',
      title: 'My Receipts',
      meta: i.collectiveSoon
        ? 'Opening soon'
        : r && r.pending > 0
          ? `${r.pending} pending`
          : r && r.count > 0
            ? plural(r.count, 'receipt', 'receipts')
            : 'Add a receipt',
      strong: !i.collectiveSoon && Boolean(r && r.pending > 0),
    },
    {
      href: '/account/community-spend',
      title: 'The Collective',
      meta: i.collectiveSoon ? 'Opening soon' : r && r.totalCents > 0 ? `${formatDollars(r.totalCents)} spent` : 'Where your money goes',
    },
  ]
  if (i.claim) {
    tiles.push({
      href: '/account/claims',
      title: 'My Claims',
      meta: i.claim.pending ? '1 pending' : i.claim.status,
      strong: i.claim.pending,
    })
  }
  return tiles
}
