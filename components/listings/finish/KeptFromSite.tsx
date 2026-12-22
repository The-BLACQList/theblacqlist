'use client'

import { useId, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Archive, Loader2 } from 'lucide-react'

import { updateListingContentAction } from '@/lib/actions/dashboard/updateListingContent'
import { addListingFaqAction } from '@/lib/actions/dashboard/addListingFaq'
import { importMySitePhotosAction } from '@/lib/actions/dashboard/siteImport'
import { dropHeldAction } from '@/lib/actions/dashboard/importHeld'
import { MAX_PHOTOS_PER_IMPORT } from '@/lib/import/limits'
import { chunk, type ImportCard } from '@/lib/import/ownerImport'
import { heldAddable, heldContentPairs, heldSummary, type HeldAllowance, type HeldRow } from '@/lib/import/held'
import type { UpgradeTarget } from '@/lib/stripe/planChecks'
import type { ImportSaved } from './SiteImport'

// =============================================================================
// Ticket 399: Kept for After Upgrade, on the edit page.
// =============================================================================
// What the website import found that the plan couldn't show yet. Waiting, it
// says what's kept and links to the upgrade. Once the plan has room, Add What
// We Kept brings it all in with one tap, through the same actions as the
// cards, so the server's plan checks still apply. Rows go once they're added,
// or when the owner says Don't Keep These.
// =============================================================================

const PRIMARY =
  'inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-brand-black px-4 font-subhead text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50 look-new:h-11'
const SECONDARY =
  'inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-charcoal/20 bg-white px-4 font-subhead text-sm font-semibold text-brand-black hover:bg-charcoal/5 disabled:opacity-50 look-new:h-11'

interface Props {
  listingId: string
  held: HeldRow[]
  allowance: HeldAllowance
  /** The plan that shows what still waits, or null when none is for sale. */
  upgradeTo: UpgradeTarget
  hasCover: boolean
  /** After adding: the cards to refresh, and the new About for the preview. */
  onSaved: (saved: ImportSaved) => void
}

export function KeptFromSite({ listingId, held, allowance, upgradeTo, hasCover, onSaved }: Props) {
  const router = useRouter()
  const ids = useId()
  const [pending, startTransition] = useTransition()
  const [rights, setRights] = useState(false)
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [added, setAdded] = useState<string | null>(null)

  const { now, waiting, stale } = heldAddable(held, allowance)
  const photos = now.filter((h) => h.kind === 'photo')
  // Only stale rows left (the owner added them another way): nothing to say.
  if (now.length === 0 && waiting.length === 0 && added === null) return null

  function addAll() {
    setError(null)
    if (photos.length > 0 && !rights) {
      setError('Confirm you own these photos or have permission to use them.')
      document.getElementById(`${ids}-rights`)?.focus()
      return
    }
    startTransition(async () => {
      const done: string[] = stale.map((h) => h.id)
      const cards = new Set<ImportCard>()
      const values: Omit<ImportSaved, 'cards'> = {}
      let problem: string | null = null
      const keep = (message: string) => {
        problem ??= message
      }

      const content = now.filter((h) => h.kind === 'social' || h.kind === 'about_full')
      const pairs = heldContentPairs(content)
      if (pairs.length > 0) {
        const fd = new FormData()
        fd.set('listing_id', listingId)
        for (const [k, v] of pairs) fd.set(k, v)
        const result = await updateListingContentAction(null, fd)
        if (result && 'error' in result && result.error) keep(result.error)
        else {
          done.push(...content.map((h) => h.id))
          if (content.some((h) => h.kind === 'social')) cards.add('social')
          const about = pairs.find(([k]) => k === 'description')?.[1]
          if (about !== undefined) {
            cards.add('about')
            values.description = about
          }
        }
      }

      for (const h of now.filter((x) => x.kind === 'faq')) {
        const fd = new FormData()
        fd.set('listing_id', listingId)
        fd.set('question', h.payload.question ?? '')
        fd.set('answer', h.payload.answer ?? '')
        const result = await addListingFaqAction(null, fd)
        if (result && 'error' in result && result.error) keep(result.error)
        else {
          done.push(h.id)
          cards.add('faq')
        }
      }

      let coverSet = hasCover
      for (const batch of chunk(photos, MAX_PHOTOS_PER_IMPORT)) {
        const urls = batch.map((h) => h.payload.url ?? '')
        const result = await importMySitePhotosAction({
          listingId,
          urls,
          coverUrl: coverSet ? null : (urls[0] ?? null),
          rightsConfirmed: rights,
        })
        if (!result.ok) {
          keep(result.error)
          break
        }
        coverSet ||= result.coverSet
        // A photo the site no longer serves won't come in again, so it goes too.
        const tried = new Set(result.photos.map((p) => p.url))
        done.push(...batch.filter((h) => tried.has(h.payload.url ?? '')).map((h) => h.id))
        const failed = result.photos.filter((p) => !p.ok && p.role === 'gallery').length
        if (failed > 0) keep(failed === 1 ? '1 photo didn’t come in.' : `${failed} photos didn’t come in.`)
      }

      const addedNow = now.filter((h) => done.includes(h.id))
      if (done.length > 0) await dropHeldAction({ listingId, ids: done })
      if (cards.size > 0) onSaved({ cards: [...cards], ...values })
      setAdded(addedNow.length > 0 ? heldSummary(addedNow) : null)
      setError(problem)
      router.refresh()
    })
  }

  function dropAll() {
    startTransition(async () => {
      const result = await dropHeldAction({ listingId, ids: held.map((h) => h.id) })
      if (!result.ok) {
        setError('We couldn’t clear these. Please try again.')
        return
      }
      setAsking(false)
      router.refresh()
    })
  }

  const titleId = `${ids}-title`
  return (
    <section
      aria-labelledby={titleId}
      data-testid="kept-from-site"
      className="flex flex-col gap-4 rounded-xl border border-charcoal/10 bg-white px-5 py-5"
    >
      <div className="flex min-w-0 items-start gap-3">
        <Archive className="mt-1 size-5 shrink-0 text-brand-black" aria-hidden="true" />
        <div className="min-w-0">
          <h2 id={titleId} className="font-headline text-xl leading-snug text-brand-black">
            {now.length > 0
              ? `Ready to Add: ${heldSummary(now)}`
              : waiting.length > 0
                ? `${heldSummary(waiting)} Waiting`
                : 'Added from Your Site'}
          </h2>
          <p className="mt-1 font-body text-sm leading-relaxed text-charcoal">
            {now.length > 0
              ? 'We kept these from your website when your plan had no room. Your plan has room now.'
              : waiting.length > 0
                ? upgradeTo
                  ? `We kept these from your website. They come with ${upgradeTo}, and you can add them with one tap after you upgrade.`
                  : 'We kept these from your website for when your plan has room.'
                : `${added ?? 'What we kept'} is on your page now.`}
          </p>
          {now.length > 0 && waiting.length > 0 && (
            <p className="mt-1 font-body text-sm text-charcoal-soft">
              {heldSummary(waiting)} still {waiting.length === 1 ? 'waits' : 'wait'} for a bigger plan.
            </p>
          )}
          {added && now.length === 0 && waiting.length > 0 && (
            <p className="mt-1 font-body text-sm text-charcoal-soft">{added} came in.</p>
          )}
        </div>
      </div>

      {now.length > 0 && photos.length > 0 && (
        <label className="flex items-start gap-2 font-body text-sm text-charcoal sm:pl-8">
          <input
            id={`${ids}-rights`}
            type="checkbox"
            className="mt-0.5 size-4"
            checked={rights}
            disabled={pending}
            onChange={(e) => setRights(e.target.checked)}
          />
          <span>I own these photos or have permission to use them.</span>
        </label>
      )}

      {error && (
        <p role="alert" className="font-body text-sm text-red-700 sm:pl-8">
          {error}
        </p>
      )}

      {held.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 sm:pl-8">
          {now.length > 0 ? (
            <button type="button" className={PRIMARY} disabled={pending} onClick={addAll}>
              {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              Add What We Kept
            </button>
          ) : (
            upgradeTo && (
              <Link href="/dashboard/upgrade" className={PRIMARY}>
                Upgrade to {upgradeTo}
              </Link>
            )
          )}
          {asking ? (
            <>
              <span className="font-body text-sm text-charcoal">Clear everything we kept?</span>
              <button type="button" className={SECONDARY} disabled={pending} onClick={dropAll}>
                Yes, Clear Them
              </button>
              <button type="button" className={SECONDARY} disabled={pending} onClick={() => setAsking(false)}>
                Keep Them
              </button>
            </>
          ) : (
            <button type="button" className={SECONDARY} disabled={pending} onClick={() => setAsking(true)}>
              Don’t Keep These
            </button>
          )}
        </div>
      )}
    </section>
  )
}
