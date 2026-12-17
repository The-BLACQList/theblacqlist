import Link from 'next/link'
import { ChevronRight } from 'lucide-react'

export interface AccountTile {
  href: string
  title: string
  /** One short line: a count, a status, or what is there. */
  meta: string
  /** A status worth seeing (a pending receipt or claim). */
  strong?: boolean
}

/**
 * Ticket 389 (My Account round 2): Your Account as tiles. The lifetime
 * numbers fold into them (All Saved, My Reviews, My Receipts), and Claim
 * Your Page is the one dark tile: the page's only claim prompt for members.
 */
export function AccountTiles({ tiles }: { tiles: AccountTile[] }) {
  return (
    <section aria-labelledby="account-tiles-heading" className="flex flex-col gap-4">
      <h2 id="account-tiles-heading" className="font-headline text-[26px] leading-tight text-ink">
        Your Account
      </h2>
      <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 md:grid-cols-3">
        {tiles.map((t) => (
          <li key={t.href}>
            <Link
              href={t.href}
              className="group flex h-full min-h-[92px] flex-col justify-between gap-2 rounded-[6px] border border-hairline bg-white p-4 hover:border-gold"
            >
              <span className="flex items-start justify-between gap-2">
                <span className="font-subhead text-[15px] font-semibold text-ink group-hover:underline underline-offset-2">
                  {t.title}
                </span>
                <ChevronRight className="mt-0.5 size-4 shrink-0 text-charcoal-faint" aria-hidden="true" />
              </span>
              <span className={`font-subhead text-sm ${t.strong ? 'font-semibold text-amber' : 'text-charcoal'}`}>{t.meta}</span>
            </Link>
          </li>
        ))}
        <li className="col-span-2 md:col-span-1">
          <Link
            href="/claim"
            className="group flex h-full min-h-[92px] flex-col justify-between gap-2 rounded-[6px] bg-deep-bg p-4 text-off-white"
          >
            <span className="font-subhead text-xs font-bold uppercase tracking-[0.14em] text-gold">Own a Business?</span>
            <span className="flex items-center justify-between gap-2">
              <span className="font-headline text-[20px] group-hover:underline underline-offset-2">Claim Your Page</span>
              <ChevronRight className="size-4 shrink-0 text-gold" aria-hidden="true" />
            </span>
            <span className="font-subhead text-sm text-ink-soft">It&apos;s free.</span>
          </Link>
        </li>
      </ul>
    </section>
  )
}
