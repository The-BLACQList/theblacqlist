import Image from 'next/image'
import Link from 'next/link'

import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { ListRow, ListRows } from '@/components/signed-in/kit/ListRow'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'

import type { ResolvedImage } from '@/types'

import { BTN_PRIMARY, PAGE, TEXT_LINK } from './look'
import { ThinNote } from './ThinNote'

/** A place in a member list. With no logo the row is type-led (DR-002). */
export interface MemberPlace {
  id: string
  name: string
  href: string
  tagline: string | null
  /** "Atlanta, GA" */
  place: string | null
  /** From entityLogo(): the owner's logo, on a claimed page only. */
  logo?: ResolvedImage | null
}

/** "Atlanta, GA" from a listing's city join. */
export function placeLine(city: { name: string; states: { code: string } | null } | null): string | null {
  if (!city) return null
  return city.states?.code ? `${city.name}, ${city.states.code}` : city.name
}

/** Decorative: the name is beside it, so the link is not read out twice. */
function PlaceLogo({ logo }: { logo: ResolvedImage }) {
  return (
    <span className="relative block size-14 shrink-0 overflow-hidden rounded-lg border border-[#E7E6EB] bg-white">
      <Image
        src={logo.src}
        unoptimized={logo.unoptimized}
        alt=""
        fill
        sizes="56px"
        className="object-contain p-0.5"
      />
    </span>
  )
}

/**
 * The rows of places shared by Recently Viewed and Recommended. Each row is
 * one link to the place: its logo when it has one, the name (rule 19), then its
 * line and city.
 */
export function PlaceRows({ places, label }: { places: MemberPlace[]; label: string }) {
  return (
    <ListRows label={label}>
      {places.map((p) => (
        <ListRow
          key={p.id}
          title={p.name}
          href={p.href}
          media={p.logo ? <PlaceLogo logo={p.logo} /> : undefined}
          sub={
            p.tagline || p.place ? (
              <>
                {p.tagline && <span className="block line-clamp-1">{p.tagline}</span>}
                {p.place && <span className="block">{p.place}</span>}
              </>
            ) : undefined
          }
        />
      ))}
    </ListRows>
  )
}

/**
 * Ticket 419: Recently Viewed on the List template. Shown only while
 * FEATURE_SIGNED_IN_REFRESH is on; the page keeps today's markup otherwise.
 * No status to filter by, so no chips.
 */
export function ActivityView({ places }: { places: MemberPlace[] }) {
  const header = (
    <PageHeader
      eyebrow="My Account"
      title="Recently Viewed"
      sub="Places you have opened on The BLACQList, newest first."
    />
  )

  if (places.length === 0) {
    return (
      <div className={PAGE} data-testid="activity-view">
        {header}
        <EmptyState
          title="No Places Viewed Yet"
          body="When you open a place on The BLACQList, it shows here so you can find your way back."
          actions={
            <>
              <Link href="/discover" className={BTN_PRIMARY}>
                Find Places
              </Link>
              <Link href="/account/saved" className={TEXT_LINK}>
                See Places You Saved
              </Link>
            </>
          }
        />
      </div>
    )
  }

  return (
    <div className={PAGE} data-testid="activity-view">
      {header}
      <PlaceRows places={places} label="Places You Viewed" />
      {places.length === 1 && <ThinNote text="One place so far." href="/discover" label="Find More Places" />}
    </div>
  )
}
