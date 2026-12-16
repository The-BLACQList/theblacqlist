import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { Suspense } from 'react'

import { DepartmentBrowser } from '@/components/marketplace/department/DepartmentBrowser'
import { GridSkeleton } from '@/components/marketplace/department/GridSkeleton'
import { isFeatureEnabled } from '@/lib/env'
import { parseDeptFilters } from '@/lib/marketplace/departmentFilters'
import { loadDepartment } from '@/lib/marketplace/departmentPage'
import {
  FRESH_DEPARTMENT,
  isProductDepartment,
  shopperDepartmentLabel,
  type ProductDepartment,
} from '@/lib/marketplace/departments'
import { FreshPlaces } from '@/components/marketplace/fresh/FreshPlaces'
import { FRESH_COPY } from '@/lib/marketplace/freshPlaceKinds'
import { loadFreshPlaces } from '@/lib/marketplace/freshPlaces'

// Ticket 216: one Shop department (S6 A, founder 2026-11-08).
//
// The flag and the department are checked before anything streams, so an
// unknown department is a real 404 (no loading.tsx sits above this route, on
// purpose: see (index)/loading.tsx). The breadcrumb and h1 come first; the
// products stream in under a skeleton of the grid. A failed read throws to
// error.tsx beside this file, which offers Try Again.
//
// Track 3 (founder, 2026-12-16): fresh food isn't sold online, so that
// department is Fresh Near You. It leads with Black-owned farms, grocers and
// markets from the directory, then any fresh brands at stores near you, and
// shows no empty Shop card when there are none.

type Params = Promise<{ department: string }>
type Search = Promise<Record<string, string | string[] | undefined>>

function resolveDepartment(slug: string): ProductDepartment {
  if (!isFeatureEnabled('marketplaceOpen')) notFound()
  if (slug === 'services') redirect('/marketplace/services')
  if (!isProductDepartment(slug)) notFound()
  return slug
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { department } = await params
  if (!isFeatureEnabled('marketplaceOpen') || !isProductDepartment(department)) return {}
  const label = shopperDepartmentLabel(department)
  return {
    title: `${label} | Shop`,
    description:
      department === FRESH_DEPARTMENT
        ? 'Find Black-owned farms, grocers and markets near you on The BLACQList.'
        : `Shop ${label} from Black-owned brands on The BLACQList.`,
    // Every filter combination is the same page underneath.
    alternates: { canonical: `/marketplace/d/${department}` },
  }
}

export default async function DepartmentPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const department = resolveDepartment((await params).department)
  const label = shopperDepartmentLabel(department)
  const fresh = department === FRESH_DEPARTMENT

  return (
    <div className="min-h-screen bg-cream">
      <div className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-8 lg:px-8">
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-1.5 font-body text-sm text-charcoal-soft">
            <li>
              <Link
                href="/marketplace"
                className="rounded-sm hover:text-brand-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
              >
                Shop
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="text-brand-black">
              {label}
            </li>
          </ol>
        </nav>
        <h1 className="mt-2 font-headline text-3xl text-brand-black md:text-4xl">{label}</h1>
        {fresh && (
          <Suspense fallback={<GridSkeleton />}>
            <FreshPlacesSection />
          </Suspense>
        )}
        <Suspense fallback={fresh ? null : <GridSkeleton />}>
          <DepartmentResults department={department} label={label} searchParams={searchParams} fresh={fresh} />
        </Suspense>
      </div>
    </div>
  )
}

async function DepartmentResults({
  department,
  label,
  searchParams,
  fresh,
}: {
  department: ProductDepartment
  label: string
  searchParams: Search
  fresh: boolean
}) {
  const [items, query] = await Promise.all([loadDepartment(department), searchParams])
  if (fresh && items.length === 0) return null
  const browser = (
    <DepartmentBrowser
      key={department}
      department={department}
      departmentLabel={label}
      items={items}
      initialFilters={parseDeptFilters(query, department)}
    />
  )
  if (!fresh) return browser
  return (
    <section aria-labelledby="fresh-at-stores-heading" className="mt-12">
      <h2 id="fresh-at-stores-heading" className="font-headline text-2xl text-brand-black">
        {FRESH_COPY.atStoresTitle}
      </h2>
      {browser}
    </section>
  )
}

async function FreshPlacesSection() {
  return <FreshPlaces rows={await loadFreshPlaces()} />
}
