import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import type { ReactNode } from 'react'

import { ClaimBrandForm } from '@/components/marketplace/ClaimBrandForm'
import { brandClaimHref } from '@/components/marketplace/ClaimBrandLink'
import { isFeatureEnabled } from '@/lib/env'
import { createClient, createServiceClient } from '@/lib/supabase/server'

// Ticket 212: claim a directory brand. proxy.ts already sends a signed-out
// visitor to sign in and back here; the redirect below is the backstop.

interface PageProps {
  params: Promise<{ slug: string }>
}

async function listedBrand(slug: string) {
  const { data } = await createServiceClient()
    .from('directory_brands')
    .select('id, name, slug, city, state, status, claimed_by')
    .eq('slug', slug)
    .eq('status', 'listed')
    .maybeSingle()
  return data
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params
  const brand = isFeatureEnabled('marketplaceOpen') ? await listedBrand(slug) : null
  return { title: brand ? `Claim ${brand.name}` : 'Claim a Brand', robots: { index: false } }
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-screen bg-pale-lavender pt-16 pb-16 px-4">
      <div className="max-w-[640px] mx-auto">{children}</div>
    </main>
  )
}

function Note({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Shell>
      <div className="bg-white rounded-xl border border-charcoal/10 p-6 md:p-8">
        <h1 className="font-headline text-2xl text-brand-black mb-2">{title}</h1>
        <div className="font-body text-sm text-charcoal leading-relaxed space-y-4">{children}</div>
      </div>
    </Shell>
  )
}

const linkCls = 'font-subhead text-sm font-semibold text-amber hover:text-light-gold underline underline-offset-2'

export default async function ClaimBrandPage({ params }: PageProps) {
  if (!isFeatureEnabled('marketplaceOpen')) notFound()
  const { slug } = await params

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(brandClaimHref(slug))}`)

  const brand = await listedBrand(slug)
  if (!brand) notFound()

  if (brand.claimed_by === user.id) {
    return (
      <Note title="You Manage This Brand">
        <p>
          <span className="font-semibold">{brand.name}</span> is already yours.
        </p>
        <Link href={`/dashboard/brand/${brand.id}`} className={linkCls}>
          Edit Your Brand
        </Link>
      </Note>
    )
  }

  if (brand.claimed_by) {
    return (
      <Note title="This Brand Has an Owner">
        <p>
          <span className="font-semibold">{brand.name}</span> already has an owner on The BLACQList. If you
          think that&apos;s wrong,{' '}
          <Link href="/contact" className="text-amber hover:text-light-gold underline underline-offset-2">
            contact us
          </Link>
          .
        </p>
      </Note>
    )
  }

  // Their own claims are readable with their session (own-read policy).
  const { data: open } = await supabase
    .from('directory_brand_claims')
    .select('id')
    .eq('brand_id', brand.id)
    .eq('claimant_id', user.id)
    .eq('status', 'pending')
    .maybeSingle()
  if (open) {
    return (
      <Note title="We’re Checking Your Claim">
        <p>
          You asked to claim <span className="font-semibold">{brand.name}</span>. We&apos;ll show our answer on
          your dashboard.
        </p>
        <Link href="/dashboard" className={linkCls}>
          Go to Your Dashboard
        </Link>
      </Note>
    )
  }

  const where = [brand.city, brand.state].filter(Boolean).join(', ')
  return (
    <Shell>
      <div className="mb-6">
        <h1 className="font-headline text-3xl text-brand-black">Claim {brand.name}</h1>
        <p className="font-body text-sm text-charcoal-soft mt-1">
          {where ? `${where}. ` : ''}Once we approve your claim, you can keep its description, products and prices
          current from your dashboard.
        </p>
      </div>
      <div className="bg-white rounded-xl border border-charcoal/10 p-6 md:p-8">
        <ClaimBrandForm brandId={brand.id} brandName={brand.name} />
      </div>
    </Shell>
  )
}
