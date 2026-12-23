import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, ChevronRight } from 'lucide-react'

import { actionName, CARD_RADIUS, FOCUS_RING, TARGET, TILE_RADIUS, TYPE } from '@/components/account/refresh/look'
import { BeenThere } from '@/components/account/refresh/member/BeenThere'
import { Scrim } from '@/components/account/refresh/Scrim'
import { TypeLedFind } from '@/components/account/refresh/TypeLedFind'
import { SaveIconButton } from '@/components/ui/save-icon-button'
import type { Pick } from '@/lib/account/picks'
import { findFact, whatAndWhere, type SidePlan } from '@/lib/account/refresh/member'

/**
 * Ticket 409 (round 3, members C): Found for You. One large find with the
 * reason as the headline. With no photo it is a short text card, only as tall
 * as its words (474). Beside it on desktop, Your Places, Updated as a short
 * stack; on phone that comes next as a row with an end card. With no news the
 * find takes the full width (an owner may see This Week Near You there). Save
 * sits beside the link, never inside it.
 */
/** This week's pick week and its stamp (413); null when Progress and Stamps is off. */
export interface HeroBeen {
  pickWeek: string
  stamp: string | null
}

export function FoundForYou({ pick, side, been = null }: { pick: Pick | null; side: SidePlan; been?: HeroBeen | null }) {
  if (!pick && side.kind === 'none') return null
  return (
    <section aria-labelledby="found-heading" className="grid gap-4">
      <h2 id="found-heading" className="sr-only">
        Found for You
      </h2>
      <div className={`grid items-start gap-6 ${pick && side.kind !== 'none' ? 'lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]' : ''}`}>
        {pick && <FindHero pick={pick} been={been} />}
        {side.kind !== 'none' && <SideStack side={side} />}
      </div>
    </section>
  )
}

const VIEW_PAGE = `${TARGET} gap-2 justify-center rounded-full px-5 font-subhead text-base font-semibold ${FOCUS_RING}`

export function FindHero({ pick, been = null }: { pick: Pick; been?: HeroBeen | null }) {
  if (!pick.imageSrc) {
    return (
      <div className="relative" data-testid="find-hero">
        <TypeLedFind
          eyebrow="Found for You"
          reason={pick.reason}
          name={pick.name}
          href={pick.href}
          fact={whatAndWhere(pick)}
          logo={pick.logo}
          className="pr-16 md:pr-16"
        >
          <div className="flex flex-wrap items-start gap-3">
            <Link href={pick.href} aria-label={actionName('View Page', pick.name)} className={`${VIEW_PAGE} bg-ground text-white`}>
              View Page
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            {been && <BeenThere listingId={pick.listingId} name={pick.name} pickWeek={been.pickWeek} stamp={been.stamp} />}
          </div>
        </TypeLedFind>
        <SaveIconButton refresh listingId={pick.listingId} listingName={pick.name} className="top-4 right-4" />
      </div>
    )
  }
  const fact = findFact(pick)
  return (
    <article
      className={`relative isolate flex min-h-[420px] flex-col justify-end overflow-hidden bg-ground ${CARD_RADIUS}`}
      data-testid="find-hero"
    >
      {/* The place is named on the card, so the photo is decoration (A3). */}
      <Image src={pick.imageSrc} alt="" fill priority sizes="(min-width: 1024px) 600px, 100vw" className="-z-10 object-cover" />
      <Scrim />
      <div className="grid gap-2 p-5 pt-24 md:p-8">
        <p className="font-subhead text-[13px] font-semibold uppercase leading-[1.3] tracking-[0.08em] text-white">Found for You</p>
        <p className="font-headline text-[22px] font-light leading-[1.2] text-white text-balance md:text-[28px]">{pick.reason}</p>
        <h3 className="font-headline text-[20px] font-medium leading-[1.25] text-white">
          <Link href={pick.href} className={`inline-flex min-h-11 items-center underline-offset-4 hover:underline ${FOCUS_RING}`}>
            {pick.name}
          </Link>
        </h3>
        {fact && <p className="font-subhead text-sm text-white/90">{fact}</p>}
        <div className="mt-1 flex flex-wrap items-start gap-3">
          <Link href={pick.href} aria-label={actionName('View Page', pick.name)} className={`${VIEW_PAGE} bg-gold text-ground hover:bg-gold/90`}>
            View Page
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          {been && <BeenThere listingId={pick.listingId} name={pick.name} pickWeek={been.pickWeek} stamp={been.stamp} tone="photo" />}
        </div>
      </div>
      <SaveIconButton refresh listingId={pick.listingId} listingName={pick.name} className="top-4 right-4" />
    </article>
  )
}

/** Phone: a row that ends with an end card. Desktop: a stack beside the hero. */
export function SideStack({ side }: { side: SidePlan }) {
  return (
    <section aria-labelledby="side-heading" className="grid min-w-0 content-start gap-3" data-testid="find-side">
      <h2 id="side-heading" className={TYPE.cardTitle}>
        {side.title}
      </h2>
      <ul className="m-0 flex list-none snap-x gap-3 overflow-x-auto p-0 pb-1 lg:flex-col lg:overflow-visible">
        {side.items.map((item) => (
          <li key={item.key} className="w-[72vw] max-w-[300px] shrink-0 snap-start lg:w-auto lg:max-w-none">
            <Link
              href={item.href}
              className={`flex h-full min-h-11 items-center gap-3 border border-[#E7E6EB] bg-white p-3 hover:border-ground ${TILE_RADIUS} ${FOCUS_RING}`}
            >
              {item.imageSrc && (
                <span className={`relative size-16 shrink-0 overflow-hidden rounded-lg`}>
                  <Image src={item.imageSrc} alt="" fill sizes="64px" className="object-cover" />
                </span>
              )}
              <span className="grid min-w-0 gap-0.5">
                <span className="font-subhead text-[13px] font-semibold text-ink">{item.label}</span>
                <span className={`truncate ${TYPE.rowTitle}`}>{item.title}</span>
                <span className={`truncate ${TYPE.caption}`}>{item.place}</span>
              </span>
            </Link>
          </li>
        ))}
        <li className="w-[60vw] max-w-[220px] shrink-0 snap-start lg:w-auto lg:max-w-none">
          <div className={`flex h-full flex-col justify-center gap-1 bg-[#F4F4F7] p-4 ${TILE_RADIUS}`} data-testid="find-side-end">
            <p className="font-subhead text-sm font-semibold text-ink">That&apos;s everything new.</p>
            <Link
              href={side.more.href}
              className={`${TARGET} gap-1 font-subhead text-sm font-semibold text-amber underline-offset-4 hover:underline ${FOCUS_RING}`}
            >
              {side.more.label}
              <ChevronRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </li>
      </ul>
    </section>
  )
}
