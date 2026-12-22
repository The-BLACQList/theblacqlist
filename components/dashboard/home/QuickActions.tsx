import Link from 'next/link'
import { CalendarClock, ImagePlus, Megaphone, Share2, ShoppingBag } from 'lucide-react'

import {
  OwnerShareButton,
  type OwnerShareButtonProps,
} from '@/components/dashboard/OwnerShareButton'
import { FOCUS_RING } from '@/components/account/refresh/look'

const TILE =
  'flex h-full min-h-[88px] w-full flex-col justify-between gap-3 rounded-xl border border-charcoal/10 bg-white px-4 py-4 text-left transition-colors hover:border-amber-gold focus-visible:border-amber-gold focus-visible:outline-none'

// Ticket 422: the kit tile (12px corners, the Line border, ink icons), only
// while FEATURE_SIGNED_IN_REFRESH is on.
const FRESH_TILE = `flex h-full min-h-[88px] w-full flex-col justify-between gap-3 rounded-xl border border-[#E7E6EB] bg-white px-4 py-4 text-left transition-colors hover:border-ink ${FOCUS_RING}`

// One tap to the jobs owners come back for (ticket 253). Products and Services
// shows only while the Shop is open (ticket 308). Share Your Page shows only
// for a live page (ticket 359).
export function QuickActions({
  pageId,
  posts,
  shop,
  share,
  fresh = false,
}: {
  pageId: string
  posts: boolean
  shop: boolean
  share?: Omit<OwnerShareButtonProps, 'children' | 'className' | 'testId'> | null
  fresh?: boolean
}) {
  const tile = fresh ? FRESH_TILE : TILE
  const icon = fresh ? 'size-5 text-ink' : 'size-5 text-amber'
  const word = fresh
    ? 'font-subhead text-base font-semibold text-ink'
    : 'font-subhead text-sm font-semibold text-brand-black'
  const actions = [
    { href: `/dashboard/pages/${pageId}/media`, label: 'Add Photos', Icon: ImagePlus },
    ...(posts
      ? [{ href: `/dashboard/pages/${pageId}/posts`, label: 'Post an Update', Icon: Megaphone }]
      : []),
    ...(shop
      ? [{ href: '/dashboard/products', label: 'Products and Services', Icon: ShoppingBag }]
      : []),
    {
      href: `/dashboard/pages/${pageId}/special-hours`,
      label: 'Set Special Hours',
      Icon: CalendarClock,
    },
  ]
  return (
    <section aria-labelledby="quick-heading" data-testid="home-quick-actions">
      <h2
        id="quick-heading"
        className={
          fresh
            ? 'mb-3 font-headline text-[20px] font-medium leading-[1.25] text-ink'
            : 'mb-3 font-headline text-lg text-brand-black'
        }
      >
        Quick Actions
      </h2>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {share && (
          <li>
            <OwnerShareButton {...share} className={tile} testId="home-quick-share">
              <Share2 className={icon} aria-hidden="true" />
              <span className={word}>Share Your Page</span>
            </OwnerShareButton>
          </li>
        )}
        {actions.map(({ href, label, Icon }) => (
          <li key={href}>
            <Link href={href} className={tile}>
              <Icon className={icon} aria-hidden="true" />
              <span className={word}>{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
