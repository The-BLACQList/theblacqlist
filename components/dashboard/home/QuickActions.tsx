import Link from 'next/link'
import { CalendarClock, ImagePlus, Megaphone, Share2, ShoppingBag } from 'lucide-react'

import {
  OwnerShareButton,
  type OwnerShareButtonProps,
} from '@/components/dashboard/OwnerShareButton'

const TILE =
  'flex h-full min-h-[88px] w-full flex-col justify-between gap-3 rounded-xl border border-charcoal/10 bg-white px-4 py-4 text-left transition-colors hover:border-amber-gold focus-visible:border-amber-gold focus-visible:outline-none'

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
      <h2 id="quick-heading" className="mb-3 font-headline text-lg text-brand-black">
        Quick Actions
      </h2>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {share && (
          <li>
            <OwnerShareButton {...share} className={TILE} testId="home-quick-share">
              <Share2 className="size-5 text-amber" aria-hidden="true" />
              <span className="font-subhead text-sm font-semibold text-brand-black">
                Share Your Page
              </span>
            </OwnerShareButton>
          </li>
        )}
        {actions.map(({ href, label, Icon }) => (
          <li key={href}>
            <Link href={href} className={TILE}>
              <Icon className="size-5 text-amber" aria-hidden="true" />
              <span className="font-subhead text-sm font-semibold text-brand-black">{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
