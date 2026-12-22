'use client'

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { addServiceAction } from '@/lib/actions/dashboard/addService'
import { findMyServicesAction } from '@/lib/actions/dashboard/siteImport'
import { trackImportSaved } from '@/lib/analytics/siteImport'
import type { SiteFillService } from '@/lib/ai/siteFill'

// =============================================================================
// Ticket 401: Services Found, Not Typed
// =============================================================================
// On a page with a website and no services, the Services card reads the site
// itself and lists what it found, all ticked. One tap adds them; typing one
// yourself is a link. The page only shows this with no services, so it goes
// away once any are added. The read is kept in the browser for a week, so
// opening the editor again doesn't read the site again.
// =============================================================================

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

type Phase =
  | { kind: 'loading' }
  | { kind: 'found'; host: string; services: SiteFillService[] }
  | { kind: 'none' }
  | { kind: 'error' }

interface Props {
  listingId: string
  /** The page's saved website, as typed; only used for the cache key and the loading line. */
  websiteUrl: string
  /** The owner's own Add form, shown under "Add One Yourself" and when nothing was found. */
  form: ReactNode
  /** How many found services are waiting to be added (0 when none), for the meter's hint. */
  onWaiting?: (count: number) => void
}

function siteHost(url: string): string {
  try {
    return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).host.replace(/^www\./, '')
  } catch {
    return url
  }
}

const cacheKey = (listingId: string, host: string) => `bl:found-services:${listingId}:${host}`

type Found = { host: string; services: SiteFillService[] }

function parseCache(raw: string | null): Found | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as { at?: number; host?: string; services?: SiteFillService[] }
    if (typeof v.at !== 'number' || Date.now() - v.at > WEEK_MS) return null
    if (typeof v.host !== 'string' || !Array.isArray(v.services)) return null
    return { host: v.host, services: v.services }
  } catch {
    return null
  }
}

/** The raw cached read if it is still fresh, else null. A string, so the store snapshot is stable. */
function readCacheRaw(key: string): string | null {
  try {
    const raw = window.localStorage.getItem(key)
    return parseCache(raw) ? raw : null
  } catch {
    return null
  }
}

const noSubscribe = () => () => {}

function phaseOf(found: Found): Phase {
  return found.services.length === 0 ? { kind: 'none' } : { kind: 'found', ...found }
}

function writeCache(key: string, host: string, services: SiteFillService[] | null): void {
  try {
    if (services === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, JSON.stringify({ at: Date.now(), host, services }))
  } catch {
    // Private windows and blocked storage: the card still works, it just reads again next time.
  }
}

export function FoundServices({ listingId, websiteUrl, form, onWaiting }: Props) {
  const host = siteHost(websiteUrl)
  const key = cacheKey(listingId, host)
  // A read from the last week wins (server render: none, so it starts as loading).
  const cachedRaw = useSyncExternalStore(noSubscribe, () => readCacheRaw(key), () => null)
  const cached = useMemo(() => parseCache(cachedRaw), [cachedRaw])
  const [fetched, setFetched] = useState<Phase | null>(null)
  // Everything starts ticked; this holds the ones the owner unticked.
  const [unticked, setUnticked] = useState<Set<number>>(() => new Set())
  const [ownOpen, setOwnOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const phase: Phase = fetched ?? (cached ? phaseOf(cached) : { kind: 'loading' })

  // Reads the site; resolves to the next phase (never rejects), caching a good read.
  const readSite = useCallback(
    () =>
      findMyServicesAction({ listingId }).then(
        (res): Phase => {
          if (res.ok) {
            writeCache(key, res.host, res.services)
            return phaseOf(res)
          }
          return res.reason === 'limited' || res.reason === 'failed' ? { kind: 'error' } : { kind: 'none' }
        },
        (): Phase => ({ kind: 'error' })
      ),
    [listingId, key]
  )

  // No fresh read in the browser: read the site once.
  useEffect(() => {
    if (readCacheRaw(key) !== null) return
    let live = true
    void readSite().then((next) => {
      if (live) setFetched(next)
    })
    return () => {
      live = false
    }
  }, [key, readSite])

  function tryAgain() {
    setFetched({ kind: 'loading' })
    setUnticked(new Set())
    void readSite().then(setFetched)
  }

  const ticked = new Set(
    phase.kind === 'found' ? phase.services.map((_, i) => i).filter((i) => !unticked.has(i)) : []
  )
  const waiting = ticked.size
  useEffect(() => {
    onWaiting?.(waiting)
  }, [waiting, onWaiting])

  async function addTicked() {
    if (phase.kind !== 'found') return
    setSaving(true)
    setError(null)
    let added = 0
    let failed = 0
    // In site order, one at a time, so they land in the same order as the site.
    for (const [i, s] of phase.services.entries()) {
      if (!ticked.has(i)) continue
      const fd = new FormData()
      fd.set('listing_id', listingId)
      fd.set('name', s.name)
      fd.set('description', s.description ?? '')
      fd.set('price_display', s.priceDisplay ?? '')
      const result = await addServiceAction(null, fd)
      if (result && 'error' in result) failed += 1
      else added += 1
    }
    setSaving(false)
    if (added > 0) {
      writeCache(key, host, null)
      trackImportSaved('services', listingId, {
        fields: 0,
        services: added,
        faqs: 0,
        photos: 0,
        logo: 0,
        button: 0,
        before: null,
        after: null,
      })
    }
    if (failed > 0) {
      setError(
        added > 0
          ? `Added ${added}. ${failed} didn’t save. Add those yourself below.`
          : 'Those didn’t save. Please try again.'
      )
    }
  }

  if (phase.kind === 'loading') {
    return (
      <div className="rounded-xl border border-charcoal/10 bg-white px-5 py-4" aria-live="polite">
        <p className="flex items-center gap-2 font-body text-sm text-charcoal-soft">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Looking for services on {host}…
        </p>
      </div>
    )
  }

  if (phase.kind !== 'found') {
    return (
      <>
        {phase.kind === 'error' && (
          <p className="font-body text-xs text-charcoal-soft">
            We couldn’t read {host} just now.{' '}
            <button
              type="button"
              onClick={tryAgain}
              className="inline-flex min-h-11 items-center font-semibold text-brand-black underline underline-offset-2"
            >
              Try Again
            </button>
          </p>
        )}
        {form}
      </>
    )
  }

  const n = ticked.size
  return (
    <div className="flex flex-col gap-4">
      <div
        className="rounded-xl border border-amber-gold/40 bg-white shadow-[inset_3px_0_0_var(--color-amber)] look-new:border-[#85838A]"
        data-found-services=""
      >
        <div className="border-b border-charcoal/8 px-5 py-4">
          <h3 className="font-headline text-base text-brand-black">
            We Found {phase.services.length} {phase.services.length === 1 ? 'Service' : 'Services'} on{' '}
            {phase.host}
          </h3>
          <p className="mt-0.5 font-body text-xs text-charcoal-soft">
            Drafted from your site. Check them after you add them.
          </p>
        </div>
        <ul className="divide-y divide-charcoal/8 px-5">
          {phase.services.map((s, i) => (
            <li key={`${s.name}-${i}`} className="py-3">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 accent-brand-black"
                  checked={ticked.has(i)}
                  onChange={(e) => {
                    const next = new Set(unticked)
                    if (e.target.checked) next.delete(i)
                    else next.add(i)
                    setUnticked(next)
                  }}
                />
                <span className="min-w-0">
                  <span className="block font-body text-sm text-brand-black">
                    {s.name}
                    {s.priceDisplay ? <span className="text-charcoal-soft"> · {s.priceDisplay}</span> : null}
                  </span>
                  {s.description && (
                    <span className="mt-0.5 block font-body text-xs text-charcoal-soft">{s.description}</span>
                  )}
                </span>
              </label>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-charcoal/8 px-5 py-4">
          <button
            type="button"
            onClick={() => void addTicked()}
            disabled={n === 0 || saving}
            className="inline-flex min-h-10 items-center gap-2 rounded-full bg-brand-black px-5 font-subhead text-sm font-semibold text-white disabled:opacity-50 look-new:min-h-11"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {saving ? 'Adding…' : n === 1 ? 'Add This Service' : `Add These ${n} Services`}
          </button>
          <button
            type="button"
            onClick={() => setOwnOpen((v) => !v)}
            aria-expanded={ownOpen}
            className="font-subhead text-sm text-amber underline underline-offset-2"
          >
            Add One Yourself
          </button>
          {error && (
            <p className="w-full font-body text-xs text-red-700" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
      {ownOpen && form}
    </div>
  )
}
