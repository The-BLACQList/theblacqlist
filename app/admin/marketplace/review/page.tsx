import type { Metadata } from 'next'
import Link from 'next/link'

import { ClearStrikesForm, ProductReviewActions, ReviewFlash } from '@/components/admin/ProductReviewActions'
import { FOCUS_RING } from '@/components/account/refresh/look'
import { AdminEmpty, AdminTabs } from '@/components/admin/AdminKit'
import { TAG_SHAPE } from '@/components/admin/adminClasses'
import {
  MK_BODY,
  MK_CARD,
  MK_CARD_TITLE,
  MK_INNER_TITLE,
  MK_INSET,
  MK_LINK_SM,
  MK_META,
  MK_SECTION,
} from '@/components/admin/marketplace/look'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill, statusWord, type StatusKind } from '@/components/signed-in/kit/StatusPill'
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

/** The photo's place on the product page, in words. */
function slotName(kind: string): string {
  return isPhotoSlot(kind) ? SLOT_LABELS[kind] : statusWord(kind)
}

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

const PLAIN_H3 = 'font-subhead'

/** `status` draws one of the four pills; anything else is a fact, so a tag (rule 36). */
function Tag({ children, status }: { children: string; status?: StatusKind }) {
  if (status) return <StatusPill status="" label={children} kind={status} />
  return <span className={`rounded-full py-0.5 font-subhead ${TAG_SHAPE}`}>{children}</span>
}

function Card({ card }: { card: ReviewCard }) {
  const p = card.product
  const live = staysLiveWhileWaiting(card.kind) && p.reviewStatus === 'approved' && !p.hiddenReason
  const photos = card.heldPhotoId ? card.photos.filter((ph) => ph.id === card.heldPhotoId) : card.photos
  return (
    <article
      className={`border bg-white p-5 space-y-4 ${MK_CARD}`}
      data-review-card={card.kind}
      data-product-id={p.id}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap gap-1.5">
            <Tag>{REVIEW_KIND_LABELS[card.kind]}</Tag>
            {live ? <Tag status="done">Live While It Waits</Tag> : null}
            {p.hiddenReason === 'reports' ? <Tag status="no">Hidden by Reports</Tag> : null}
            {p.hiddenReason === 'proof_overdue' ? <Tag status="no">Hidden, Proof Late</Tag> : null}
            {p.madeWithAi ? <Tag>Made with AI</Tag> : null}
          </div>
          <h2 className={MK_CARD_TITLE}>{p.name}</h2>
          {card.kind === 'new_seller' ? (
            <p className={`font-body ${MK_BODY}`} data-review-hint>
              One of this seller’s first 3 products. Approve it to put it in the Shop.
            </p>
          ) : null}
          <p className={MK_META}>
            {card.seller.shopName} · Sent {when(card.createdAt)}
            {p.status === 'active' && p.reviewStatus === 'approved' ? (
              <>
                {' · '}
                <Link
                  href={`/marketplace/products/${p.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`gap-1 ${MK_LINK_SM}`}
                >
                  View in Shop <span className="sr-only inline">, {p.name} </span>→
                </Link>
              </>
            ) : null}
          </p>
        </div>
        <div className={`font-body space-y-0.5 min-w-[12rem] ${MK_INSET}`}>
          <p className="font-subhead font-semibold text-brand-black">
            {TRUST_LABELS[card.seller.trust] ?? (statusWord(card.seller.trust))}
          </p>
          <p>
            Strikes: {card.seller.strikes} of {STRIKES_TO_SUSPEND}
            {card.seller.suspendedAt ? ' · Paused' : ''}
          </p>
          <p>Approved: {card.seller.approvedCount} · Not Approved: {card.seller.rejectedCount}</p>
          <p>Live Now: {card.seller.liveCount}</p>
        </div>
      </header>

      {card.reports.length > 0 && (
        <section className={`border-red-700/15 space-y-2 border-0 ${MK_INSET}`}>
          <h3
            className={`font-subhead ${MK_INNER_TITLE}`}
          >
            {card.reports.length === 1 ? '1 Report' : `${card.reports.length} Reports`}
          </h3>
          <ul className="space-y-1.5">
            {card.reports.map((r) => (
              <li key={r.id} className={`font-body ${MK_BODY}`}>
                <span className="font-semibold">{r.reason}</span>
                <span className="text-charcoal">
                  {' '}
                  · {when(r.createdAt)} · {r.signedIn ? 'Signed In' : 'Signed Out'}
                </span>
                {r.note ? <span className="block text-ink">“{r.note}”</span> : null}
              </li>
            ))}
          </ul>
        </section>
      )}

      {card.kind === 'proof_uploaded' && card.proof && (
        <section className="space-y-2">
          <h3 className={`${PLAIN_H3} ${MK_INNER_TITLE}`}>Proof Photo</h3>
          {card.proof.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- a 10 minute signed link to a private bucket
            <img src={card.proof.photoUrl} alt={`Proof Photo of ${p.name}`} className="max-h-[32rem] w-auto rounded-lg border border-charcoal/10" />
          ) : (
            <p className={`font-body ${MK_BODY}`}>The photo could not be loaded. Reload the page.</p>
          )}
          <p className={`font-body ${MK_BODY}`}>
            Look for the item beside a handwritten note with {card.seller.shopName} and the date it was taken.
          </p>
        </section>
      )}

      {card.proof && card.kind !== 'proof_uploaded' && (
        <p className={`font-body ${MK_BODY}`}>
          Proof Photo requested · {card.proof.status === 'uploaded' ? 'Sent, in the queue' : `Due ${when(card.proof.dueAt)}`}
        </p>
      )}

      <section className="space-y-2">
        <h3 className={`${PLAIN_H3} ${MK_INNER_TITLE}`}>
          {card.heldPhotoId ? 'Held Photo' : 'Photos'}
        </h3>
        {!card.heldPhotoId && photos.length > 0 ? (
          <p className={MK_META}>
            Choose a photo to open it full size.
          </p>
        ) : null}
        {photos.length === 0 ? (
          <p className={`font-body ${MK_BODY}`}>No photos.</p>
        ) : (
          <div className={card.heldPhotoId ? 'space-y-4' : 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4'}>
            {photos.map((ph, i) => (
              <figure key={ph.id} className="min-w-0 space-y-1">
                {ph.url ? (
                  <a
                    href={ph.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`block ${FOCUS_RING}`}
                    aria-label={
                      `Open Photo Full Size, ${slotName(ph.kind)} photo ${i + 1} of ${photos.length}, ${p.name}`
                    }
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- the uploaded file itself; the link opens it full size */}
                    <img
                      src={ph.url}
                      alt={`${slotName(ph.kind)} photo of ${p.name}`}
                      data-review-photo
                      className={
                        card.heldPhotoId
                          ? 'max-h-[28rem] w-auto max-w-full rounded-lg border border-charcoal/10'
                          : 'aspect-square w-full rounded-lg border border-charcoal/10 bg-[#f5f5f7] object-contain'
                      }
                    />
                  </a>
                ) : null}
                <figcaption className={`flex flex-wrap gap-1.5 ${MK_META}`}>
                  <Tag>{slotName(ph.kind)}</Tag>
                  <Tag>
                    {`${VERDICT_LABELS[ph.verdict ?? 'unknown'] ?? 'Couldn’t Read'}${
                      ph.aiKind ? ` · ${statusWord(ph.aiKind)}` : ''
                    }`}
                  </Tag>
                  {ph.reviewStatus === 'held' ? (
                    <Tag status="waiting">
                      Held
                    </Tag>
                  ) : null}
                  {ph.realConfirmedAt ? (
                    <span>
                      Seller said it’s a real photo ·{' '}
                      {when(ph.realConfirmedAt)}
                    </span>
                  ) : null}
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </section>

      {!card.heldPhotoId && (
        <section className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1">
            <h3 className={`${PLAIN_H3} ${MK_INNER_TITLE}`}>Variants</h3>
            {card.variants.length === 0 ? (
              <p className={`font-body ${MK_BODY}`}>
                {p.priceCents != null ? formatPriceCents(p.priceCents) : 'No price'}
              </p>
            ) : (
              <ul className={`font-body space-y-0.5 ${MK_BODY}`}>
                {card.variants.map((v) => (
                  <li
                    key={v.id}
                    className={v.isActive ? '' : 'text-charcoal-soft no-underline'}
                  >
                    {v.label} · {v.priceCents != null ? formatPriceCents(v.priceCents) : 'No price'} · {v.stock}
                    {!v.isActive ? ' · Off' : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="space-y-1">
            <h3 className={`${PLAIN_H3} ${MK_INNER_TITLE}`}>Details</h3>
            <p className={`font-body ${MK_BODY}`}>
              {p.productKind === 'digital' ? 'Digital' : 'Physical'}
              {p.restrictedCategory
                ? ` · Restricted: ${statusWord(p.restrictedCategory)} · ${
                    p.restrictedAttestedAt ? `Attested ${when(p.restrictedAttestedAt)}` : 'Not Attested'
                  }`
                : ''}
            </p>
            {p.description ? (
              <p
                className={`font-body whitespace-pre-line line-clamp-none ${MK_BODY}`}
              >
                {p.description}
              </p>
            ) : null}
          </div>
        </section>
      )}

      <ProductReviewActions
        queueId={card.queueId}
        kind={card.kind}
        canRequestProof={canRequestProof(card.kind)}
        proofOpen={card.proof !== null}
        productName={p.name}
      />
    </article>
  )
}

export default async function ProductReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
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
      <PageHeader
        title="Product Review"
        sub="New sellers’ first 3 products, spot checks, held photos, Proof Photos and shopper reports."
        back={{ href: '/admin/marketplace', label: 'Marketplace' }}
      />

      <ReviewFlash />

      {/* The strip never says zero (rules 33 and 34). */}
      <AdminTabs
        label="Product Review Queue"
        keepEmpty
        current={`/admin/marketplace/review?tab=${tab}`}
        tabs={TABS.map(({ value, label, count }) => ({
          label: label,
          href: `/admin/marketplace/review?tab=${value}`,
          count: count > 0 ? count : undefined,
        }))}
      />

      {cards.length === 0 ? (
        <AdminEmpty
          title={tab === 'open' ? 'Nothing to Review' : 'No Proof Photos Owed'}
          body={
            tab === 'open'
              ? 'New products, held photos and shopper reports show here.'
              : 'Sellers you ask for a Proof Photo show here until they send it.'
          }
        />
      ) : (
        <div className="space-y-4">
          {cards.map((card) => (
            <Card key={card.queueId} card={card} />
          ))}
          {more ? (
            <p className={`font-body text-center ${MK_BODY}`}>
              Showing the first 25. Handle these and the next ones appear.
            </p>
          ) : null}
        </div>
      )}

      <section aria-labelledby="standing-heading" className="space-y-3">
        <h2
          id="standing-heading"
          className={MK_SECTION}
        >
          Sellers with Strikes
        </h2>
        {sellers.length === 0 ? (
          <p className={`font-body ${MK_BODY}`}>
            No seller has a strike.
          </p>
        ) : (
          <div
            className={`border bg-white divide-[#E7E6EB] ${MK_CARD}`}
          >
            {sellers.map((s) => (
              <div
                key={s.listingId}
                className="p-4 flex flex-wrap items-start justify-between gap-3"
              >
                <div>
                  <h3
                    className={`font-subhead ${MK_INNER_TITLE}`}
                  >
                    {s.shopName}
                  </h3>
                  <p className={MK_META}>
                    Strikes: {s.strikes} of {STRIKES_TO_SUSPEND}
                    {s.suspendedAt ? ` · Paused ${when(s.suspendedAt)}` : ''}
                  </p>
                </div>
                {founder ? (
                  <div className="w-full sm:w-80">
                    <ClearStrikesForm listingId={s.listingId} shopName={s.shopName} />
                  </div>
                ) : (
                  <p className={MK_META}>
                    The founder can clear strikes.
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
