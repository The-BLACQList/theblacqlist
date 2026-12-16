import { notFound, redirect } from 'next/navigation'
import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'

import { requireOwner } from '@/lib/dashboard/guard'
import { createClient } from '@/lib/supabase/server'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { ProductEditor } from '@/components/marketplace/editor/ProductEditor'
import { ProductPhotos } from '@/components/marketplace/editor/ProductPhotos'
import { ProductFilesPanel } from '@/components/marketplace/editor/ProductFilesPanel'
import { WhereToBuy } from '@/components/marketplace/stockists/WhereToBuy'
import { updateProductAction } from '@/lib/actions/marketplace/updateProduct'
import { STAGE_LABELS } from '@/lib/marketplace/productReview'
import { loadProductWorkspace } from '@/lib/marketplace/productWorkspace'

interface Props {
  params: Promise<{ productId: string }>
  searchParams: Promise<{ created?: string; copied?: string }>
}

export const metadata: Metadata = { title: 'Edit Product | Dashboard' }

export default async function EditProductPage({ params, searchParams }: Props) {
  if (!sellingOpen()) redirect('/dashboard/products')

  const { productId } = await params
  const { created, copied } = await searchParams
  const owner = await requireOwner()
  const supabase = await createClient()

  const ws = await loadProductWorkspace(supabase, productId, owner.user.id)
  if (!ws) notFound()
  const { product, listing, kind, stage } = ws

  return (
    <div className="max-w-6xl space-y-6">
      <div>
        <Link
          href="/dashboard/products"
          className="inline-flex items-center gap-1.5 font-subhead text-xs text-charcoal-faint hover:text-charcoal mb-3"
        >
          <ArrowLeft className="size-3" aria-hidden="true" />
          Back to Products
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-headline text-2xl text-brand-black">Edit Product</h1>
          <span
            className="rounded-full bg-charcoal/10 px-2.5 py-0.5 font-subhead text-xs font-semibold text-charcoal"
            data-product-stage={stage}
          >
            {STAGE_LABELS[stage]}
          </span>
        </div>
        <p className="font-body text-sm text-charcoal-soft mt-0.5">
          {product.name} on {listing.name}
        </p>
      </div>

      {created === '1' && (
        <p role="status" className="rounded-lg bg-pale-lavender/60 px-4 py-3 font-body text-sm text-brand-black">
          Saved as a Draft. Add your photos{kind === 'digital' ? ' and the download file' : ''}, then send it for review.
        </p>
      )}

      {copied === '1' && (
        <p role="status" className="rounded-lg bg-pale-lavender/60 px-4 py-3 font-body text-sm text-brand-black" data-testid="product-copied">
          Copy Saved as a Draft. Photos{kind === 'digital' ? ' and files' : ''} stay with the first product, so add your own here, then send it for review.
        </p>
      )}

      {ws.imported && stage === 'draft' && (
        <div role="status" className="rounded-lg bg-pale-lavender/60 px-4 py-3 font-body text-sm text-brand-black" data-testid="product-imported">
          <p className="font-subhead font-semibold">Imported From Shopify</p>
          <p className="mt-0.5">
            {kind === 'digital'
              ? 'Check the price, add the download file, then send it for review.'
              : 'Set your stock, pick how it ships, and move your real photos to Main and Real. Then send it for review.'}
          </p>
        </div>
      )}

      <ProductEditor
        action={updateProductAction}
        listings={[listing]}
        product={product}
        options={ws.options}
        variants={ws.variants}
        shippingProfiles={ws.shippingProfiles}
        photos={ws.photos}
        photoVariants={ws.photoVariants}
        files={ws.files}
        shopReturnDays={ws.shopReturnDays}
        stageLabel={STAGE_LABELS[stage]}
        photosSlot={
          <>
            <ProductPhotos
              productId={product.id}
              productKind={kind}
              photos={ws.photos}
              variants={ws.photoVariants}
              creativeArea={ws.creativeArea}
              hideTitle
            />
            {kind === 'digital' && <ProductFilesPanel productId={product.id} files={ws.files} />}
          </>
        }
      />

      {/* Ticket 213: stores that carry it. A download has no shelf. */}
      {kind === 'physical' && (
        <div className="max-w-3xl rounded-xl border border-charcoal/10 bg-white p-6">
          <WhereToBuy product={{ kind: 'marketplace', id: product.id }} returnPath={`/dashboard/products/${product.id}/edit`} />
        </div>
      )}
    </div>
  )
}
