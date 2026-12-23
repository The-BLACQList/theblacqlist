import Image from 'next/image'

import type { ResolvedImage } from '@/types'

/**
 * A place's logo on a row or a text card (419, 474). Decorative: the name is
 * beside it, so the link is not read out twice. Only drawn when the place has a
 * logo (entityLogo); there is no empty box and no lettered tile (DR-002).
 */
export function PlaceLogo({ logo }: { logo: ResolvedImage }) {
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
