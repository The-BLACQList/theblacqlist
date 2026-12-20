import type { Metadata } from 'next'
import Link from 'next/link'

import { ClearStrikesForm, ProductReviewActions, ReviewFlash } from '@/components/admin/ProductReviewActions'
import { requireAdmin } from '@/lib/admin/guard'
import { formatPriceCents } from '@/lib/marketplace/priceLabel'
import { SLOT_LABELS, isPhotoSlot } from '@/lib/marketplace/photoPolicy'
import {
  REVIEW_KIND_LABELS,
  STRIKES_TO_SUSPEND,
  canRequestProof,
  staysLiveWhileWaiting,
} from '@/lib/marketplace/moderation'
import {
  loadReviewQueue,
  reviewQueueCounts,
  sellersWithStrikes,
  type ReviewCard,
  type ReviewTab,
} from '@/lib/marketplace/reviewQueue'
import { createServiceClient } from '@/lib/supabase/server'

// Ticket 223 (+355): the Shop's review queue. A person looks at each new
// seller's first 3 products, about 1 in 10 after that, held photos, Proof
// Photos and shopper reports. See lib/marketplace/reviewDecisions.ts.

export const metadata: Metadata = { title: 'Product Review' }
export const dynamic = 'force-dynamic'

const VERDICT_LABELS: Record<string, string> = {
  clean: 'No AI Tags Found',
  ai_tagged: 'AI Tags Found',
  unknown: 'Couldn’t Read',
}

const TRUST_LABELS: Record<string, string> = { new: 'New Seller', trusted: 'Trusted Seller' }

function when(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/New_York',
  })
}

function Tag({ children, tone = 'plain' }: { children: React.ReactNode; tone?: 'plain' | 'amber' | 'red' }) {
  const cls =
    tone === 'amber'
      ? 'bg-amber-gold/15 text-amber'
      : tone === 'red'
        ? 'bg-red-50 text-red-800'
        : 'bg-[#f5f5f7] text-charcoal-soft'
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 font-subhead text-[11px] font-semibold ${cls}`}>
      {children}
    </span>
  )
}

function Card({ card }: { card: ReviewCard }) {
  const p = card.product
  const live = staysLiveWhileWaiting(card.kind) && p.reviewStatus === 'approved' && !p.hiddenReason
  const photos = card.heldPhotoId ? card.photos.filter((ph) => ph.id === card.heldPhotoId) : card.photos
  return (
    <article
      className="rounded-xl border border-charcoal/10 bg-white p-5 space-y-4"
      data-review-card={card.kind}
      data-product-id={p.id}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap gap-1.5">
            <Tag tone={card.kind === 'listing_report' ? 'red' : 'amber'}>{REVIEW_KIND_LABELS[card.kind]}</Tag>
            {live ? <Tag>Live While It Waits</Tag> : null}
            {p.hiddenReason === 'reports' ? <Tag tone="red">Hidden by Reports</Tag> : null}
            {p.hiddenReason === 'proof_overdue' ? <Tag tone="red">Hidden, Proof Late</Tag> : null}
            {p.madeWithAi ? <Tag>Made with AI</Tag> : null}
          </div>
          <h2 className="font-subhead text-base font-semibold text-brand-black">{p.name}</h2>
          {card.kind === 'new_seller' ? (
            <p className="font-body text-sm text-charcoal" data-review-hint>
              One of this seller’s first 3 products. Approve it to put it in the Shop.
            </p>
          ) : null}
          <p className="font-body text-xs text-charcoal-soft">
            {card.seller.shopName} · Sent {when(card.createdAt)}
            {p.status === 'active' && p.reviewStatus === 'approved' ? (
              <>
                {' · '}
                <Link
                  href={`/marketplace/products/${p.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-amber hover:text-light-gold"
                >
                  View in Shop →
                </Link>
              </>
            ) : null}
          </p>
        </div>
        <div className="rounded-lg bg-[#f5f5f7] px-3 py-2 font-body text-xs text-charcoal space-y-0.5 min-w-[12rem]">
          <p className="font-subhead font-semibold text-brand-black">{TRUST_LABELS[card.seller.trust] ?? card.seller.trust}</p>
          <p>
            Strikes: {card.seller.strikes} of {STRIKES_TO_SUSPEND}
            {card.seller.suspendedAt ? ' · Paused' : ''}
          </p>
          <p>Approved: {card.seller.approvedCount} · Not Approved: {card.seller.rejectedCount}</p>
          <p>Live Now: {card.seller.liveCount}</p>
        </div>
      </header>

      {card.reports.length > 0 && (
        <section className="rounded-lg border border-red-700/15 bg-red-50/50 p-3 space-y-2">
          <h3 className="font-subhead text-xs font-semibold text-red-800 uppercase tracking-wide">
            {card.reports.length === 1 ? '1 Report' : `${card.reports.length} Reports`}
          </h3>
          <ul className="space-y-1.5">
            {card.reports.map((r) => (
              <li key={r.id} className="font-body text-sm text-charcoal">
                <span className="font-semibold">{r.reason}</span>
                <span className="text-charcoal-soft">
                  {' '}
                  · {when(r.createdAt)} · {r.signedIn ? 'Signed In' : 'Signed Out'}
                </span>
                {r.note ? <span className="block text-charcoal-soft">“{r.note}”</span> : null}
              </li>
            ))}
          </ul>
        </section>
      )}

      {card.kind === 'proof_uploaded' && card.proof && (
        <section className="space-y-2">
          <h3 className="font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide">Proof Photo</h3>
          {card.proof.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- a 10 minute signed link to a private bucket
            <img src={card.proof.photoUrl} alt={`Proof Photo of ${p.name}`} className="max-h-[32rem] w-auto rounded-lg border border-charcoal/10" />
          ) : (
            <p className="font-body text-sm text-charcoal-soft">The photo could not be loaded. Reload the page.</p>
          )}
          <p className="font-body text-xs text-charcoal-soft">
            Look for the item beside a handwritten note with {card.seller.shopName} and the date it was taken.
          </p>
        </section>
      )}

      {card.proof && card.kind !== 'proof_uploaded' && (
        <p className="font-body text-sm text-charcoal">
          Proof Photo requested · {card.proof.status === 'uploaded' ? 'Sent, in the queue' : `Due ${when(card.proof.dueAt)}`}
        </p>
      )}

      <section className="space-y-2">
        <h3 className="font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide">
          {card.heldPhotoId ? 'Held Photo' : 'Photos'}
        </h3>
        {!card.heldPhotoId && photos.length > 0 ? (
          <p className="font-body text-xs text-charcoal-soft">Click a photo to open it full size.</p>
        ) : null}
        {photos.length === 0 ? (
          <p className="font-body text-sm text-charcoal-soft">No photos.</p>
        ) : (
          <div className={card.heldPhotoId ? 'space-y-4' : 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4'}>
            {photos.map((ph) => (
              <figure key={ph.id} className="min-w-0 space-y-1">
                {ph.url ? (
                  <a href={ph.url} target="_blank" rel="noopener noreferrer" className="block" aria-label="Open Photo Full Size">
                    {/* eslint-disable-next-line @next/next/no-img-element -- the uploaded file itself; the link opens it full size */}
                    <img
                      src={ph.url}
                      alt=""
                      data-review-photo
                      className={
                        card.heldPhotoId
                          ? 'max-h-[28rem] w-auto max-w-full rounded-lg border border-charcoal/10'
                          : 'aspect-square w-full rounded-lg border border-charcoal/10 bg-[#f5f5f7] object-contain'
                      }
                    />
                  </a>
                ) : null}
                <figcaption className="flex flex-wrap gap-1.5 font-body text-xs text-charcoal-soft">
                  <Tag>{isPhotoSlot(ph.kind) ? SLOT_LABELS[ph.kind] : ph.kind}</Tag>
                  <Tag tone={ph.verdict === 'ai_tagged' ? 'red' : 'plain'}>
                    {VERDICT_LABELS[ph.verdict ?? 'unknown'] ?? 'Couldn’t Read'}
                    {ph.aiKind ? ` · ${ph.aiKind}` : ''}
                  </Tag>
                  {ph.reviewStatus === 'held' ? <Tag tone="amber">Held</Tag> : null}
                  {ph.realConfirmedAt ? <span>Real-photo tick {when(ph.realConfirmedAt)}</span> : null}
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </section>

      {!card.heldPhotoId && (
        <section className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1">
            <h3 className="font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide">Variants</h3>
            {card.variants.length === 0 ? (
              <p className="font-body text-sm text-charcoal-soft">
                {p.priceCents != null ? formatPriceCents(p.priceCents) : 'No price'}
              </p>
            ) : (
              <ul className="font-body text-sm text-charcoal space-y-0.5">
                {card.variants.map((v) => (
                  <li key={v.id} className={v.isActive ? '' : 'text-charcoal-soft line-through'}>
                    {v.label} · {v.priceCents != null ? formatPriceCents(v.priceCents) : 'No price'} · {v.stock}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="space-y-1">
            <h3 className="font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide">Details</h3>
            <p className="font-body text-sm text-charcoal">
              {p.productKind === 'digital' ? 'Digital' : 'Physical'}
              {p.restrictedCategory
                ? ` · Restricted: ${p.restrictedCategory}, attested ${when(p.restrictedAttestedAt)}`
                : ''}
            </p>
            {p.description ? (
              <p className="font-body text-sm text-charcoal-soft whitespace-pre-line line-clamp-6">{p.description}</p>
            ) : null}
          </div>
        </section>
      )}

      <ProductReviewActions
        queueId={card.queueId}
        kind={card.kind}
        canRequestProof={canRequestProof(card.kind)}
        proofOpen={card.proof !== null}
      />
    </article>
  )
}

export default async function ProductReviewPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const admin = await requireAdmin()
  const { tab: rawTab } = await searchParams
  const tab: ReviewTab = rawTab === 'waiting' ? 'waiting' : 'open'
  const service = createServiceClient()
  const [{ cards, more }, counts, sellers] = await Promise.all([
    loadReviewQueue(service, tab),
    reviewQueueCounts(service),
    sellersWithStrikes(service),
  ])
  const founder = admin.role === 'super_admin'

  const TABS: { value: ReviewTab; label: string; count: number }[] = [
    { value: 'open', label: 'To Review', count: counts.toReview },
    { value: 'waiting', label: 'Waiting on Seller', count: counts.waitingOnSeller },
  ]

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <Link href="/admin/marketplace" className="font-subhead text-xs text-charcoal-soft hover:text-brand-black">
          ← Marketplace
        </Link>
        <h1 className="font-headline text-2xl text-brand-black mt-1">Product Review</h1>
        <p className="font-body text-sm text-charcoal-soft mt-0.5">
          New sellers’ first 3 products, spot checks, held photos, Proof Photos and shopper reports.
        </p>
      </div>

      <ReviewFlash />

      <div className="flex gap-1 border-b border-charcoal/10">
        {TABS.map(({ value, label, count }) => (
          <Link
            key={value}
            href={`/admin/marketplace/review?tab=${value}`}
            className={`px-4 py-2 font-subhead text-sm font-semibold border-b-2 -mb-px transition-colors ${
              tab === value
                ? 'border-amber-gold text-amber'
                : 'border-transparent text-charcoal-soft hover:text-brand-black'
            }`}
          >
            {label} ({count})
          </Link>
        ))}
      </div>

      {cards.length === 0 ? (
        <div className="rounded-xl border border-charcoal/10 bg-white px-6 py-12 text-center">
          <p className="font-body text-sm text-charcoal-soft">
            {tab === 'open' ? 'Nothing to review right now.' : 'No sellers owe a Proof Photo.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {cards.map((card) => (
            <Card key={card.queueId} card={card} />
          ))}
          {more ? (
            <p className="font-body text-xs text-charcoal-soft text-center">
              Showing the first 25. Handle these and the next ones appear.
            </p>
          ) : null}
        </div>
      )}

      <section aria-labelledby="standing-heading" className="space-y-3">
        <h2 id="standing-heading" className="font-subhead text-base font-semibold text-brand-black">
          Sellers with Strikes
        </h2>
        {sellers.length === 0 ? (
          <p className="font-body text-sm text-charcoal-soft">No seller has a strike.</p>
        ) : (
          <div className="rounded-xl border border-charcoal/10 bg-white divide-y divide-charcoal/5">
            {sellers.map((s) => (
              <div key={s.listingId} className="p-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-subhead text-sm font-semibold text-brand-black">{s.shopName}</p>
                  <p className="font-body text-xs text-charcoal-soft">
                    Strikes: {s.strikes} of {STRIKES_TO_SUSPEND}
                    {s.suspendedAt ? ` · Paused ${when(s.suspendedAt)}` : ''}
                  </p>
                </div>
                {founder ? (
                  <div className="w-full sm:w-80">
                    <ClearStrikesForm listingId={s.listingId} />
                  </div>
                ) : (
                  <p className="font-body text-xs text-charcoal-soft">The founder can clear strikes.</p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
