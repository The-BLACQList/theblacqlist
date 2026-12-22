import Link from 'next/link'
import type { Route } from 'next'
import type { ReactNode } from 'react'

import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { Notice } from '@/components/signed-in/kit/Notice'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill, statusWord } from '@/components/signed-in/kit/StatusPill'
import { BTN_PRIMARY, BTN_SECONDARY, PAGE, TEXT_LINK } from '@/components/signed-in/member/look'
import type { MarketplaceAllowance } from '@/lib/marketplace/entitlements'

type Kind = 'product' | 'service'

const WORDS: Record<Kind, { one: string; many: string; base: string }> = {
  product: { one: 'Product', many: 'Products', base: '/dashboard/products' },
  service: { one: 'Service', many: 'Services', base: '/dashboard/services' },
}

/**
 * Ticket 425 (Signed-In Refresh): the header around the add and edit pages for
 * products and services. Editing, the page is named for the item and shows its
 * status in words.
 */
export function CatalogEditorFrame({
  kind,
  item,
  children,
}: {
  kind: Kind
  /** The saved item, when editing. */
  item?: { name: string; status: string }
  children: ReactNode
}) {
  const w = WORDS[kind]
  return (
    <div className={PAGE} data-testid={`${kind}-editor-view`}>
      <PageHeader
        eyebrow="My Business"
        title={item ? item.name : `Add ${w.one}`}
        sub={
          item
            ? `Edit this ${kind}. Every field is needed unless it says Optional.`
            : `List a new ${kind} in The BLACQList Marketplace. Every field is needed unless it says Optional.`
        }
        back={{ href: w.base, label: `Back to ${w.many}` }}
        actions={item ? <StatusPill status={item.status} label={statusWord(item.status)} /> : undefined}
      />
      {children}
    </div>
  )
}

/** NoListingsNotice in the new look: a product needs a page to live on first. */
export function NoPagesYet({ kind }: { kind: Kind }) {
  return (
    <EmptyState
      title="Add Your Business First"
      body={`${WORDS[kind].many} live on a business page. Add your business, then come back and list your first ${kind}.`}
      actions={
        <>
          <Link href="/add-business" className={BTN_PRIMARY}>
            Add Your Business
          </Link>
          <Link href="/dashboard/pages" className={TEXT_LINK}>
            Check Its Review Status
          </Link>
        </>
      }
    />
  )
}

/** AllowanceNotice in the new look: the same three answers and the same next steps. */
export function AllowanceLine({
  allowances,
  names,
  kind,
  growthOpen,
}: {
  allowances: MarketplaceAllowance[]
  names: Record<string, string>
  kind: Kind
  growthOpen: boolean
}) {
  const w = WORDS[kind]
  const nameOf = (id: string) => names[id] ?? 'Business Page'
  const eligible = allowances.filter((a) => a.canAddMore)

  if (eligible.length === 0) {
    const needsUpgrade = allowances.some((a) => !a.tierIncludesStorefront)
    const canUpgrade = needsUpgrade && growthOpen
    const next = canUpgrade
      ? { href: '/dashboard/upgrade', label: 'See Growth' }
      : needsUpgrade
        ? { href: '/for-vendors#for-vendors-waitlist', label: 'Join the Waitlist' }
        : { href: w.base, label: `Manage Your ${w.many}` }
    return (
      <Notice
        alert
        title={
          canUpgrade
            ? "Your Plan Doesn't Include a Storefront"
            : needsUpgrade
              ? "Marketplace Selling Isn't Open Yet"
              : "You've Used All Your Marketplace Listings"
        }
        action={
          <Link href={next.href as Route} className={BTN_SECONDARY}>
            {next.label}
          </Link>
        }
      >
        {canUpgrade
          ? 'Storefronts come with Growth. Move a business page to Growth to list up to 25 products and services on it.'
          : needsUpgrade
            ? "Join the waitlist and we'll email you the day it opens."
            : "Products and services share one allowance on each business page. Archive something you're no longer offering to free up a slot."}
        <ul className="m-0 mt-2 grid list-none gap-1 p-0">
          {allowances.map((a) => (
            <li key={a.listingId} className="break-words">
              {nameOf(a.listingId)}:{' '}
              {a.tierIncludesStorefront
                ? `${a.used} of ${a.limit} marketplace listings used`
                : canUpgrade
                  ? 'no storefront on this plan'
                  : 'storefront not open yet'}
            </li>
          ))}
        </ul>
      </Notice>
    )
  }

  const limited = eligible.filter((a) => a.limit !== null)
  if (limited.length === 0) return null
  return (
    <ul className="m-0 grid list-none gap-1 p-0 font-subhead text-base text-charcoal" data-testid="allowance-left">
      {limited.map((a) => (
        <li key={a.listingId} className="break-words">
          <span className="font-semibold text-ink">{nameOf(a.listingId)}</span>: {(a.limit ?? 0) - a.used} of {a.limit} marketplace
          listings left
        </li>
      ))}
    </ul>
  )
}
