'use client'

import { useState } from 'react'

import { BannerCropDialog, BannerPanel, type BannerSource } from '@/components/dashboard/BannerEditor'
import { LogoPanel } from '@/components/dashboard/LogoPanel'
import { useLookNew } from '@/components/signed-in/LookNew'

// Shop round 2, 2e: the logo and banner in Shop Settings. The page editor's
// own panels (tickets 185, 311), so the page and the storefront share one
// logo and one banner and a change here shows in both.

export function ShopLook({
  listingId,
  logoUrl,
  bannerUrl,
  creator,
  claimed,
}: {
  listingId: string
  logoUrl: string | null
  bannerUrl: string | null
  creator: boolean
  claimed: boolean
}) {
  const lookNew = useLookNew()
  const [cropSource, setCropSource] = useState<BannerSource | null>(null)
  const closeCrop = () => {
    if (cropSource && !cropSource.remote) URL.revokeObjectURL(cropSource.url)
    setCropSource(null)
  }
  return (
    <div className="space-y-4" data-testid="settings-look">
      <LogoPanel listingId={listingId} logoUrl={logoUrl} creator={creator} claimed={claimed} />
      <BannerPanel listingId={listingId} bannerUrl={bannerUrl} onCrop={setCropSource} photosBelow={!lookNew} />
      <BannerCropDialog key={cropSource?.url ?? 'none'} listingId={listingId} source={cropSource} onClose={closeCrop} />
    </div>
  )
}
