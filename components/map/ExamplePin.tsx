import Image from 'next/image'
import { Store } from 'lucide-react'

import { PIN_PATH } from '@/components/map/photoPin'

/**
 * What a logo pin looks like, for For Business (ticket 440, board v4 8A). The
 * picture is our own map with no businesses on it, and the pin holds a plain
 * shop icon, never a real business's logo. The page keeps text at 14px or more,
 * so the map credit does too.
 */
export function ExamplePin({ plan }: { plan: string }) {
  return (
    <figure className="mt-4 max-w-[560px] overflow-hidden rounded-2xl border border-hairline bg-white">
      <div className="relative h-52 bg-stone-200">
        <Image
          src="/images/for-business/example-map.webp"
          alt=""
          width={735}
          height={208}
          className="h-full w-full object-cover"
        />
        <span
          role="img"
          aria-label="A gold map pin with a shop icon where your logo goes"
          className="absolute left-1/2 top-6 h-[108px] w-[88px] -translate-x-1/2 drop-shadow-md"
        >
          <svg
            viewBox="0 0 44 54"
            aria-hidden="true"
            className="absolute inset-0 h-full w-full overflow-visible"
          >
            <path d={PIN_PATH} fill="none" stroke="var(--color-ink)" strokeWidth={6} />
            <path d={PIN_PATH} fill="none" stroke="#fff" strokeWidth={4} />
            <path d={PIN_PATH} fill="var(--color-gold)" />
          </svg>
          <span className="absolute left-1/2 top-[38.9%] flex size-[66px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-ink">
            <Store className="size-8" strokeWidth={1.75} aria-hidden="true" />
          </span>
        </span>
        <p className="absolute bottom-0 right-0 rounded-tl-lg bg-white px-2 py-0.5 font-body text-sm text-ink">
          Protomaps © OpenStreetMap
        </p>
      </div>
      <figcaption className="border-t border-hairline px-4 py-3 font-body text-sm text-charcoal">
        <span className="font-semibold text-ink">Example Pin</span> · {plan}
      </figcaption>
    </figure>
  )
}
