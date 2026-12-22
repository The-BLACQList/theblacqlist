import type { ReactNode } from 'react'
import Link from 'next/link'
import { Download, Plus } from 'lucide-react'

import { CreatedBanner } from '@/components/marketplace/CreatedBanner'
import { ProductsManager, type ManagedRow } from '@/components/marketplace/sell/ProductsManager'
import { ProductsToolbar } from '@/components/marketplace/sell/ProductsToolbar'
import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { FilterTabs } from '@/components/signed-in/kit/FilterTabs'
import { Notice } from '@/components/signed-in/kit/Notice'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { BLOCK, BLOCK_TITLE } from '@/components/signed-in/owner/OwnerHome'
import { BTN_PRIMARY, BTN_SECONDARY, PAGE, TEXT_LINK } from '@/components/signed-in/shop/buttons'
import {
  PRODUCT_TABS,
  PRODUCT_TAB_EMPTY,
  PRODUCT_TAB_LABELS,
  listHref,
  type ListParams,
  type ProductTab,
} from '@/lib/marketplace/productsList'

/**
 * Ticket 430: the Shop's products list in the new look (board v3, List). One
 * Primary, Add Product. The Shopify offer is a second action on the empty card
 * and a short card under a list of one or two; past that it is a button.
 */
export function ProductsView({
  created,
  archived,
  paused,
  hiddenNotice,
  proofs,
  editorOpen,
  pages,
  chosenId,
  params,
  total,
  counts,
  matching,
  rows,
  view,
  addHref,
  importHref,
}: {
  created?: string
  archived: boolean
  paused: boolean
  hiddenNotice: ReactNode
  proofs: ReactNode
  editorOpen: boolean
  pages: { id: string; name: string }[]
  chosenId: string | null
  params: ListParams
  /** Every product on the pages shown, archived ones too. */
  total: number
  counts: Record<ProductTab, number>
  /** How many match the tab and the search. */
  matching: number
  rows: ManagedRow[]
  view: { page: number; pages: number }
  addHref: string
  importHref: string
}) {
  const offerImport = editorOpen && total > 0 && total < 3
  const pageHref = (listing: string | null) => listHref({ ...params, listing, page: 1 })
  const tabHref = (tab: ProductTab) => listHref(params, { tab, page: 1 })

  return (
    <div className={`${PAGE} pb-24`} data-testid="products-page">
      <PageHeader
        eyebrow="My Business"
        title="Products"
        sub="Add, edit and restock what you sell in the Shop."
        actions={
          editorOpen && total > 0 ? (
            <>
              {!offerImport && (
                <Link href={importHref} className={BTN_SECONDARY} data-testid="products-import">
                  <Download className="size-4 shrink-0" aria-hidden="true" />
                  Import from Shopify
                </Link>
              )}
              <Link href={addHref} className={BTN_PRIMARY} data-testid="products-add">
                <Plus className="size-4 shrink-0" aria-hidden="true" />
                Add Product
              </Link>
            </>
          ) : undefined
        }
      />

      <CreatedBanner status={created} kind="product" />
      {archived && (
        <div role="status">
          <Notice title="Product Archived">
            It is hidden from the Shop and nothing was deleted.
          </Notice>
        </div>
      )}
      {hiddenNotice}
      {paused && (
        <div role="status" data-shop-paused="">
          <Notice tone="problem" title="Your Shop Is Paused">
            Your products are out of the Shop after 3 strikes. Please still ship any open orders.
            Reply to our email if you think this is a mistake.
          </Notice>
        </div>
      )}
      {proofs}

      {pages.length > 1 && (
        <div
          data-testid="products-page-chooser"
          className="[&_a]:whitespace-normal! [&_a]:[overflow-wrap:anywhere]"
        >
          <FilterTabs
            label="Choose a Page"
            tabs={[
              { label: 'Your Pages', href: pageHref(null) },
              ...pages.map((p) => ({ label: p.name, href: pageHref(p.id) })),
            ]}
            current={pageHref(chosenId)}
            keepEmpty
          />
        </div>
      )}

      {total === 0 ? (
        <EmptyState
          title="No Products Yet"
          body="Add your first product to start selling in the Shop."
          actions={
            editorOpen && (
              <>
                <Link href={addHref} className={BTN_PRIMARY} data-testid="products-add">
                  <Plus className="size-4 shrink-0" aria-hidden="true" />
                  Add Your First Product
                </Link>
                <Link
                  href={importHref}
                  className={BTN_SECONDARY}
                  data-testid="products-import-card"
                >
                  <Download className="size-4 shrink-0" aria-hidden="true" />
                  Import from Shopify
                </Link>
              </>
            )
          }
        />
      ) : (
        <>
          <div data-testid="products-tabs">
            <FilterTabs
              label="Product Status"
              tabs={PRODUCT_TABS.map((t) => ({
                label: PRODUCT_TAB_LABELS[t],
                href: tabHref(t),
                count: counts[t],
                testId: `products-tab-${t}`,
              })).filter((t, i) => i === 0 || t.count > 0 || PRODUCT_TABS[i] === params.tab)}
              current={tabHref(params.tab)}
              keepEmpty
            />
          </div>

          <ProductsToolbar params={params} />

          {matching === 0 ? (
            <div data-testid="products-empty">
              <EmptyState
                title={params.q ? `No Products Match “${params.q}”` : PRODUCT_TAB_EMPTY[params.tab]}
                body={
                  params.q
                    ? 'Try another name, type or SKU.'
                    : params.tab === 'all'
                      ? 'Choose Archived to see the ones you put away.'
                      : 'Choose another status to see your other products.'
                }
                actions={
                  (params.q || params.tab !== 'all') && (
                    <Link
                      href={listHref(params, { q: '', tab: 'all', page: 1 })}
                      className={BTN_SECONDARY}
                    >
                      See Your Products
                    </Link>
                  )
                }
              />
            </div>
          ) : (
            <ProductsManager
              key={`${params.tab}-${params.q}-${params.sort}-${view.page}`}
              rows={rows}
              editorOpen={editorOpen}
            />
          )}

          {view.pages > 1 && (
            <nav
              aria-label="Pages"
              className="flex flex-wrap items-center justify-between gap-3"
              data-testid="products-pager"
            >
              {view.page > 1 ? (
                <Link href={listHref(params, { page: view.page - 1 })} className={BTN_SECONDARY}>
                  Back
                </Link>
              ) : (
                <span />
              )}
              <span className="font-subhead text-sm text-charcoal">
                Page {view.page} of {view.pages} · {matching} Products
              </span>
              {view.page < view.pages ? (
                <Link href={listHref(params, { page: view.page + 1 })} className={BTN_SECONDARY}>
                  Next
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}

          {offerImport && (
            <section
              aria-labelledby="products-import-title"
              className={`${BLOCK} flex flex-wrap items-center justify-between gap-4`}
            >
              <div className="min-w-0 flex-[1_1_320px]">
                <h2 id="products-import-title" className={BLOCK_TITLE}>
                  Bring Your Shopify Products
                </h2>
                <p className="mt-1 font-body text-base text-charcoal">
                  They come in as drafts, so nothing goes live until you finish each one.
                </p>
              </div>
              <Link href={importHref} className={TEXT_LINK} data-testid="products-import-card">
                Start Import
              </Link>
            </section>
          )}
        </>
      )}
    </div>
  )
}
