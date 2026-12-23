import Link from 'next/link'
import { CalendarClock, ImagePlus, Megaphone, Share2, ShoppingBag } from 'lucide-react'

import {
  OwnerShareButton,
  type OwnerShareButtonProps,
} from '@/components/dashboard/OwnerShareButton'
import { FOCUS_RING } from '@/components/account/refresh/look'

// Ticket 422: the kit tile (12px corners, the Line border, ink icons).
const TILE = `flex h-full min-h-[88px] w-full flex-col justify-between gap-3 rounded-xl border border-[#E7E6EB] bg-white px-4 py-4 text-left transition-colors hover:border-ink ${FOCUS_RING}`

// One tap to the jobs owners come back for (ticket 253). Products and Services
// shows only while the Shop is open (ticket 308). Share Your Page shows only
// for a live page (ticket 359).
export function QuickActions({
  pageId,
  posts,
  shop,
  share,
}: {
  pageId: string
  posts: boolean
  shop: boolean
  share?: Omit<OwnerShareButtonProps, 'children' | 'className' | 'testId'> | null
}) {
  const icon = 'size-5 text-ink'
  const word = 'font-subhead text-base font-semibold text-ink'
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
        className="mb-3 font-headline text-[20px] font-medium leading-[1.25] text-ink"
      >
        Quick Actions
      </h2>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {share && (
          <li>
            <OwnerShareButton {...share} className={TILE} testId="home-quick-share">
              <Share2 className={icon} aria-hidden="true" />
              <span className={word}>Share Your Page</span>
            </OwnerShareButton>
          </li>
        )}
        {actions.map(({ href, label, Icon }) => (
          <li key={href}>
            <Link href={href} className={TILE}>
              <Icon className={icon} aria-hidden="true" />
              <span className={word}>{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
