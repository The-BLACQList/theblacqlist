'use client'

import { useEffect, useId, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Check, Globe, Loader2, Sparkles } from 'lucide-react'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { trackImportSaved, trackSiteImport, type ImportTrigger } from '@/lib/analytics/siteImport'
import type { ImportSurface } from '@/lib/import/importEvents'
import { callAction } from '@/lib/net/callAction'
import { readMySiteAction, importMySitePhotosAction } from '@/lib/actions/dashboard/siteImport'
import { updateListingContentAction } from '@/lib/actions/dashboard/updateListingContent'
import { updateCtaAction } from '@/lib/actions/dashboard/updateCta'
import { updateCategoryAction } from '@/lib/actions/dashboard/updateCategory'
import { addServiceAction } from '@/lib/actions/dashboard/addService'
import { addListingFaqAction } from '@/lib/actions/dashboard/addListingFaq'
import { rejectSuggestionAction } from '@/lib/actions/ai/rejectSuggestion'
import { PlanLimitNote } from '@/components/dashboard/PlanLimitNote'
import { MAX_PHOTOS_PER_IMPORT } from '@/lib/import/limits'
import { BANNER_MIN_WIDTH, BANNER_SIZE_TIP } from '@/lib/media/banner'
import type { UpgradeTarget } from '@/lib/stripe/planChecks'
import type { SiteFindings } from '@/lib/import/read-site'
import type { PhotoImportOutcome } from '@/lib/import/siteImportCore'
import {
  cardsFor,
  chunk,
  importRows,
  pairsFor,
  photoChoices,
  rowsOfKind,
  withAboutDraft,
  withNameChoice,
  type ImportCard,
  type ImportOptions,
  type ImportRow,
  type PageNow,
} from '@/lib/import/ownerImport'
import { fullImportRows } from '@/lib/import/fillRows'
import { heldFromReview, heldSummary } from '@/lib/import/held'
import { holdImportFindsAction } from '@/lib/actions/dashboard/importHeld'
import { importPercents, type ChecklistArgs } from '@/lib/import/importMeter'
import { EDIT_TABS, tabForAnchor } from '@/lib/listings/editTabs'
import { useChangedCards, useProfileSave } from './ProfileSave'
import { useWritingHelp } from './WritingHelp'

// "Import from my website" on the owner edit page (part C, 2026-11-13). Reads
// the owner's site once, shows each finding beside what the page has now, and
// saves only what the owner ticks. A field that already has a value starts
// unticked. Photos come in only when picked, with the owner's say-so.

export interface ImportSaved {
  cards: ImportCard[]
  name?: string
  description?: string
  // Ticket 398: the drafted lines the preview and Google card show at once.
  tagline?: string
  metaTitle?: string
  metaDescription?: string
}

interface Props {
  listingId: string
  now: PageNow
  options: ImportOptions
  hasCover: boolean
  /** Photos the plan has room for now. Picks are sent in batches of one import each. */
  photoRoom: number
  /** The plan's photo cap and the upgrade that raises it, for the "plan full" note. */
  photoPlan: { limit: number | null; upgradeTo: UpgradeTarget; nextLimit: number | null }
  /**
   * Writing an About from the site uses writing help, a Starter feature. True
   * when it is locked on this plan, so the sheet can say so instead.
   */
  aboutLocked: boolean
  /** After a save: which cards to refresh, and the new name and about for the preview. */
  onSaved: (saved: ImportSaved) => void
  /** Anything came in, fields or photos (ticket 392 closes the Fill card on it). */
  onImported?: () => void
  /** Ticket 398: the strength meter's inputs, for "Takes Your Page from 40% to 92%". */
  meterArgs?: ChecklistArgs
  /** Ticket 475: the fuller import is on, so the intro says what it reads and that AI helps. */
  fullFill?: boolean
}

type Phase =
  | { kind: 'enter' }
  | { kind: 'review'; findings: SiteFindings; rows: ImportRow[]; fullFill: boolean }
  | {
      kind: 'done'
      saved: string[]
      failedPhotos: PhotoImportOutcome[]
      coverSet: boolean
      error: string | null
      /** Ticket 399: what was kept for after an upgrade, e.g. "4 Social Links". */
      kept: string | null
    }

const PRIMARY =
  'inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand-black px-4 font-subhead text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50 h-11'
const SECONDARY =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-charcoal/20 bg-white px-4 font-subhead text-sm font-semibold text-brand-black hover:bg-charcoal/5 disabled:opacity-50 h-11'

const CARD_NAMES: Record<ImportCard, string> = {
  basics: 'Name',
  about: 'About',
  contact: 'Contact',
  hours: 'Hours',
  social: 'Social links',
  facts: 'Founded and Price',
  'main-button': 'Main Button',
  services: 'Services',
  faq: 'Questions',
  google: 'Search',
  photos: 'Logo',
}

/** "3 services", "1 question". */
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

// Ticket 392: one sheet, opened from the slim bar, the Fill card or the claim
// email's link (`?fill=1`). The parent owns whether it is open.

export interface ImportSheetState {
  open: boolean
  /** A fresh start each time the sheet opens. */
  session: number
  /** What opened it, for the events (ticket 390). */
  trigger: ImportTrigger
}

export function ImportSheet({
  sheet,
  onOpenChange,
  surface,
  ...props
}: Props & { sheet: ImportSheetState; onOpenChange: (open: boolean) => void; surface: ImportSurface }) {
  return (
    <Sheet open={sheet.open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-lg">
        <ImportFlow
          key={sheet.session}
          {...props}
          surface={surface}
          trigger={sheet.trigger}
          onClose={() => onOpenChange(false)}
        />
      </SheetContent>
    </Sheet>
  )
}

/** The slim bar under the strength meter. Always there on the edit page. */
export function SiteImportBar({
  listingId,
  surface,
  onOpen,
}: {
  listingId: string
  surface: ImportSurface
  onOpen: () => void
}) {
  // Ticket 390: count how often the edit-page import is seen.
  useEffect(() => trackSiteImport('shown', surface, listingId, 'bar'), [listingId, surface])

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-charcoal/10 bg-white px-4 py-3">
      <div className="flex min-w-0 items-start gap-3">
        <Globe className="mt-0.5 size-4 shrink-0 text-charcoal-soft" aria-hidden="true" />
        <p className="font-body text-sm leading-relaxed text-brand-black">
          Have a website? Bring in your details and photos, and pick what to keep.
        </p>
      </div>
      <button type="button" className={SECONDARY} onClick={onOpen}>
        Import from My Website
      </button>
    </div>
  )
}

function ImportFlow({
  listingId,
  now,
  options,
  hasCover,
  photoRoom,
  photoPlan,
  aboutLocked,
  onSaved,
  onImported,
  meterArgs,
  fullFill: fullFillOn = false,
  onClose,
  surface,
  trigger,
}: Props & { onClose: () => void; surface: ImportSurface; trigger: ImportTrigger }) {
  const router = useRouter()
  const save = useProfileSave()
  const changedCards = useChangedCards()
  const help = useWritingHelp()
  const ids = useId()
  const [draft, setDraft] = useState<AboutDraft>({ kind: 'idle' })
  // The name the owner picked or typed, or null for our best guess.
  const [nameChoice, setNameChoice] = useState<string | null>(null)
  // The draft's suggestion while it is still unused, so closing the sheet or
  // asking for another records it as not used, the way the About card does.
  const openDraft = useRef<string | null>(null)
  useEffect(
    () => () => {
      if (openDraft.current) void dropSuggestion(openDraft.current)
      openDraft.current = null
    },
    []
  )
  const [phase, setPhase] = useState<Phase>({ kind: 'enter' })
  const [url, setUrl] = useState(now.websiteUrl ?? '')
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const [photos, setPhotos] = useState<string[]>([])
  const [cover, setCover] = useState<string | null>(null)
  const [broken, setBroken] = useState<Set<string>>(new Set())
  const [rights, setRights] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function read(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    trackSiteImport('started', surface, listingId, trigger)
    startTransition(async () => {
      const called = await callAction(() => readMySiteAction({ listingId, url, surface }))
      if (!called.ok) {
        setError(called.message)
        return
      }
      const result = called.value
      if (!result.ok) {
        setError(result.error)
        return
      }
      // Ticket 398: with the full fill on, the drafted rows and the logo come too.
      const fullFill = result.fullFill === true
      const rows = fullFill
        ? fullImportRows(result.findings, result.fill ?? null, now, options)
        : importRows(result.findings, now, options)
      setTicked(new Set(rows.filter((r) => r.defaultChecked).map((r) => r.key)))
      setPhotos([])
      setCover(null)
      setRights(false)
      if (openDraft.current) void dropSuggestion(openDraft.current)
      openDraft.current = null
      setDraft({ kind: 'idle' })
      setNameChoice(null)
      setPhase({ kind: 'review', findings: result.findings, rows, fullFill })
    })
  }

  function toggle(key: string, on: boolean) {
    setTicked((cur) => {
      const next = new Set(cur)
      if (on) next.add(key)
      else next.delete(key)
      return next
    })
  }

  if (phase.kind === 'enter') {
    return (
      <>
        <SheetHeader className="border-b border-charcoal/8 px-6 py-5">
          <SheetTitle className="font-headline text-xl text-brand-black">Import from My Website</SheetTitle>
          <SheetDescription className="font-body text-sm text-charcoal-soft">
            {fullFillOn
              ? 'We read your public page and up to four more pages on your site, and AI helps suggest details. Nothing changes on your page until you pick what to keep.'
              : 'We read your public page once, when you ask. Nothing changes on your page until you pick what to keep.'}
          </SheetDescription>
        </SheetHeader>
        <form onSubmit={read} className="flex flex-col gap-4 px-6 py-5">
          <div>
            <label htmlFor={`${ids}-url`} className="mb-1 block font-subhead text-sm font-semibold text-brand-black">
              Your Website
            </label>
            <input
              id={`${ids}-url`}
              type="text"
              inputMode="url"
              autoComplete="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="yourbusiness.com"
              aria-describedby={error ? `${ids}-error` : undefined}
              className="w-full rounded-lg border border-charcoal/20 bg-white px-3 py-2 font-body text-base text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/40"
            />
            <p className="mt-1 font-body text-xs text-charcoal-soft">
              Your home page or About page works best. Link-in-bio pages work too.
            </p>
          </div>
          <ErrorLine id={`${ids}-error`} error={error} />
          <div>
            <button type="submit" className={PRIMARY} disabled={pending || !url.trim()}>
              {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {pending ? 'Reading your site…' : 'Read My Site'}
            </button>
          </div>
        </form>
      </>
    )
  }

  if (phase.kind === 'done') {
    return (
      <>
        <SheetHeader className="border-b border-charcoal/8 px-6 py-5">
          <SheetTitle className="font-headline text-xl text-brand-black">
            {phase.saved.length > 0 ? 'Brought In' : phase.kept ? 'Kept for After You Upgrade' : 'Nothing Came In'}
          </SheetTitle>
          <SheetDescription className="font-body text-sm text-charcoal-soft">
            {phase.saved.length > 0
              ? 'Saved to your page. Check each card and change anything you like.'
              : phase.kept
                ? 'Your page hasn’t changed yet.'
                : 'Your page hasn’t changed.'}
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-6 py-5" role="status">
          {phase.saved.length > 0 && (
            <ul className="flex flex-col gap-1.5">
              {phase.saved.map((line) => (
                <li key={line} className="flex items-center gap-2 font-body text-sm text-brand-black">
                  <Check className="size-4 shrink-0 text-green-600" aria-hidden="true" />
                  {line}
                </li>
              ))}
            </ul>
          )}
          {phase.coverSet && (
            <p className="font-body text-sm text-brand-black">One of the photos is now your banner. Crop it under Photos.</p>
          )}
          {phase.kept && (
            <p className="font-body text-sm text-brand-black" data-testid="import-kept">
              We kept {phase.kept} for after you upgrade. They wait at the top of your editor, ready to add with one tap.
            </p>
          )}
          {phase.failedPhotos.length > 0 && (
            <div className="rounded-lg px-3 py-2.5 bg-[#ECEBEF]">
              <p className="font-subhead text-sm font-semibold text-brand-black">
                {phase.failedPhotos.length === 1 ? 'One photo didn’t come in' : `${phase.failedPhotos.length} photos didn’t come in`}
              </p>
              <ul className="mt-1 list-disc pl-5 font-body text-xs text-charcoal">
                {[...new Set(phase.failedPhotos.map((p) => (p.ok ? '' : p.message)))].filter(Boolean).map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
              <p className="mt-1 font-body text-xs text-charcoal-soft">You can upload them under Photos & video.</p>
            </div>
          )}
          <ErrorLine id={`${ids}-error`} error={phase.error} />
          <div>
            <button type="button" className={PRIMARY} onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      </>
    )
  }

  const { findings, fullFill } = phase
  const named = nameChoice === null ? phase.rows : withNameChoice(phase.rows, nameChoice)
  const drafted = draft.kind === 'ready' ? withAboutDraft(named, draft.text, now, options.aboutLimit) : named
  // A logo the browser can't show isn't offered.
  const rows = drafted.filter((r) => !(r.kind === 'logo' && r.imageUrl && broken.has(r.imageUrl)))
  const logoRow = rows.find((r) => r.kind === 'logo') ?? null
  const logoUrl = logoRow && ticked.has(logoRow.key) ? (logoRow.imageUrl ?? null) : null
  const siteText = (findings.siteText ?? findings.about ?? '').trim()
  // Writing help needs something to write from; a few words aren't enough.
  const canWrite = siteText.length >= 40
  const choices = photoChoices(findings, logoRow?.imageUrl ?? null).filter((p) => !broken.has(p.url))
  const coverWidth = choices.find((c) => c.url === cover)?.width ?? null
  const sendPairs = pairsFor(rows, ticked)
  const cards = cardsFor(rows, ticked)
  // Ticked fields refresh their cards, which would drop what the owner typed there.
  const atRisk = cards.filter((c) => changedCards.includes(c))
  const tickedRows = rows.filter((r) => ticked.has(r.key) && r.locked === null)
  // Ticket 399: what the plan can't show yet is kept for after an upgrade.
  const keeps = fullFill && photoPlan.upgradeTo !== null
  const held = keeps
    ? heldFromReview({
        rows,
        ticked,
        photos: { choices, picked: photos, room: photoRoom, limit: photoPlan.limit, nextLimit: photoPlan.nextLimit },
        upgradeTo: photoPlan.upgradeTo,
      })
    : []
  const photosKept = held.some((h) => h.kind === 'photo')
  const nothingToSave = tickedRows.length === 0 && photos.length === 0 && held.length === 0
  const needsRights = photos.length > 0 || logoUrl !== null
  // Ticket 398: the meter as it would be after these picks.
  const meter =
    fullFill && meterArgs
      ? importPercents(meterArgs, { rows, ticked, photos: photos.length, cover: !hasCover && cover !== null })
      : null
  const detailRows = rows.filter((r) => r.kind !== 'service' && r.kind !== 'faq')
  const serviceRows = rows.filter((r) => r.kind === 'service')
  const faqRows = rows.filter((r) => r.kind === 'faq')
  const photosFull = photos.length >= photoRoom
  const roomShort = photoRoom < choices.length
  const draftUsed = draft.kind === 'ready' && ticked.has('about') && sendPairs.some(([k]) => k === 'description')

  function writeAbout() {
    if (!help || draft.kind === 'loading') return
    const previous = openDraft.current
    openDraft.current = null
    setDraft({ kind: 'loading' })
    void (async () => {
      if (previous) void dropSuggestion(previous)
      const result = await help.request('listing_description', { site_text: siteText })
      if (!result.ok) {
        setDraft({ kind: 'failed', message: result.message })
        return
      }
      openDraft.current = result.suggestion.id
      setDraft({ kind: 'ready', id: result.suggestion.id, text: result.suggestion.text, sample: result.suggestion.sample })
      toggle('about', true)
    })()
  }

  function apply() {
    setError(null)
    if (needsRights && !rights) {
      setError('Confirm you own these photos or have permission to use them.')
      document.getElementById(`${ids}-rights`)?.focus()
      return
    }
    startTransition(async () => {
      const saved: string[] = []
      let saveError: string | null = null

      const savedCards = new Set<ImportCard>()
      const values: Omit<ImportSaved, 'cards'> = {}
      let fields = 0
      let button = 0
      let category = 0
      let services = 0
      let faqs = 0
      const keep = (message: string) => {
        saveError ??= message
      }

      if (sendPairs.length > 0) {
        const fd = new FormData()
        fd.set('listing_id', listingId)
        for (const [k, v] of sendPairs) fd.set(k, v)
        // Saving the draft marks the suggestion used, as the About card's Save does.
        if (draftUsed && draft.kind === 'ready') fd.append('ai_suggestion_id', draft.id)
        const result = await updateListingContentAction(null, fd)
        if (result && 'error' in result && result.error) {
          // Nothing was saved; stay on the list so the owner can untick and retry.
          setError(result.error)
          return
        }
        if (draftUsed) openDraft.current = null
        for (const r of tickedRows) {
          if ((r.kind ?? 'content') !== 'content') continue
          saved.push(r.label)
          savedCards.add(r.card)
          fields += 1
        }
        const pick = (key: string) => sendPairs.find(([k]) => k === key)?.[1]
        values.name = pick('name')
        values.description = pick('description')
        values.tagline = pick('tagline')
        values.metaTitle = pick('meta_title')
        values.metaDescription = pick('meta_description')
      }

      // Ticket 398: the main button, each service and each question save
      // through the same actions as their cards. One failing doesn't stop the rest.
      for (const r of rowsOfKind(rows, ticked, 'button')) {
        const fd = formOf(listingId, r)
        const result = await updateCtaAction(null, fd)
        if (result && 'error' in result) keep(result.error)
        else {
          saved.push(r.label)
          savedCards.add(r.card)
          button = 1
        }
      }
      // Ticket 402: the category the import found, through its own action.
      for (const r of rowsOfKind(rows, ticked, 'category')) {
        const result = await updateCategoryAction(null, formOf(listingId, r))
        if (result && 'error' in result) keep(result.error)
        else {
          saved.push(r.label)
          savedCards.add(r.card)
          category = 1
        }
      }
      for (const r of rowsOfKind(rows, ticked, 'service')) {
        const result = await addServiceAction(null, formOf(listingId, r))
        if (result && 'error' in result) keep(result.error)
        else services += 1
      }
      if (services > 0) {
        saved.push(count(services, 'service', 'services'))
        savedCards.add('services')
      }
      for (const r of rowsOfKind(rows, ticked, 'faq')) {
        const result = await addListingFaqAction(null, formOf(listingId, r))
        if (result && 'error' in result) keep(result.error)
        else faqs += 1
      }
      if (faqs > 0) {
        saved.push(count(faqs, 'question', 'questions'))
        savedCards.add('faq')
      }

      const failedPhotos: PhotoImportOutcome[] = []
      let coverSet = false
      let logoSet = false
      let brought = 0
      // One import takes MAX_PHOTOS_PER_IMPORT, so more picks go in turns. The
      // logo (ticket 398) rides with the last batch, or alone when that's full.
      const batches = chunk(photos, MAX_PHOTOS_PER_IMPORT)
      const logoAt = logoUrl === null ? -1 : (batches.at(-1)?.length ?? MAX_PHOTOS_PER_IMPORT) < MAX_PHOTOS_PER_IMPORT ? batches.length - 1 : batches.length
      if (logoAt === batches.length) batches.push([])
      for (const [i, batch] of batches.entries()) {
        const result = await importMySitePhotosAction({
          listingId,
          urls: batch,
          coverUrl: !hasCover && !coverSet && cover && batch.includes(cover) ? cover : null,
          ...(i === logoAt ? { logoUrl } : {}),
          rightsConfirmed: rights,
        })
        if (!result.ok) {
          const left = batches.slice(i).reduce((n, b) => n + b.length, 0)
          const msg =
            brought > 0 && left > 0 ? `${result.error} ${left === 1 ? '1 photo' : `${left} photos`} didn’t come in.` : result.error
          keep(msg)
          break
        }
        brought += result.photos.filter((p) => p.ok && p.role === 'gallery').length
        failedPhotos.push(...result.photos.filter((p) => !p.ok && p.role === 'gallery'))
        coverSet ||= result.coverSet
        logoSet ||= result.logoSet
      }
      if (brought > 0) saved.push(brought === 1 ? '1 photo' : `${brought} photos`)
      if (logoSet) {
        saved.push('Logo')
        savedCards.add('photos')
      } else if (logoUrl !== null) {
        keep('Your logo didn’t come in. You can upload it under Photos.')
      }

      // Ticket 399: keep the rest for after an upgrade. A failure only skips it.
      let kept: string | null = null
      if (held.length > 0) {
        const result = await holdImportFindsAction({ listingId, items: held }).catch(() => ({ ok: false as const }))
        if (result.ok) kept = heldSummary(held)
      }

      if (savedCards.size > 0) onSaved({ cards: [...savedCards], ...values })
      if (fullFill && saved.length > 0) {
        trackImportSaved(surface, listingId, {
          fields,
          services,
          faqs,
          photos: brought,
          logo: logoSet ? 1 : 0,
          button,
          category,
          before: meter?.before ?? null,
          after: meter?.after ?? null,
        })
      }

      // A draft the owner didn't keep is recorded as not used.
      if (openDraft.current) {
        void dropSuggestion(openDraft.current)
        openDraft.current = null
      }

      if (saved.length > 0) onImported?.()
      router.refresh()
      setPhase({ kind: 'done', saved, failedPhotos, coverSet, error: saveError, kept })
    })
  }

  function renderRow(r: ImportRow) {
    const id = `${ids}-row-${r.key}`
    return (
      <li
        key={r.key}
        className={cn(
          'rounded-lg border px-3 py-2.5',
          ticked.has(r.key) && !r.locked ? 'border-brand-black' : 'border-charcoal/12'
        )}
      >
        <div className="flex items-start gap-3">
          <input
            id={id}
            type="checkbox"
            checked={ticked.has(r.key) && !r.locked}
            disabled={r.locked !== null || pending}
            onChange={(e) => toggle(r.key, e.target.checked)}
            aria-describedby={`${id}-now`}
            className="mt-1 size-4 shrink-0 accent-brand-black"
          />
          <div className="min-w-0 flex-1">
            <label htmlFor={id} className="block font-subhead text-sm font-semibold text-brand-black">
              {r.label}
            </label>
            {r.key === 'name' && r.options ? (
              <NamePicker
                idBase={id}
                options={r.options}
                value={r.found}
                disabled={pending}
                onChange={(value) => {
                  setNameChoice(value)
                  toggle('name', value.trim() !== '')
                }}
              />
            ) : r.key === 'about' && draft.kind === 'ready' ? (
              <>
                <p className="mt-0.5 flex items-center gap-1 font-body text-xs font-semibold text-charcoal">
                  <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
                  {draft.sample ? 'Sample written from your site' : 'Written from your site'}. Change
                  anything you like.
                </p>
                <textarea
                  aria-label="About, written from your site"
                  value={draft.text}
                  rows={8}
                  disabled={pending}
                  onChange={(e) => setDraft({ ...draft, text: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-charcoal/20 bg-white px-3 py-2 font-body text-sm leading-relaxed text-brand-black focus:outline-none focus:ring-2 focus:ring-amber-gold/40"
                />
              </>
            ) : (
              <p className="mt-0.5 line-clamp-4 whitespace-pre-line break-words font-body text-sm text-brand-black">
                {r.found}
              </p>
            )}
            <p id={`${id}-now`} className="mt-1 line-clamp-3 break-words font-body text-xs text-charcoal-soft">
              {r.locked
                ? keeps
                  ? `${r.locked} We’ll keep it for after you upgrade.`
                  : r.locked
                : r.current
                  ? `Now: ${r.current}`
                  : nowLine(r)}
            </p>
            {r.note && (
              <p className="mt-0.5 font-body text-xs text-charcoal-soft">
                {r.note}
                {keeps && r.full ? ' We’ll keep the whole one for after you upgrade.' : ''}
              </p>
            )}
            {r.key === 'about' && canWrite && (
              <AboutWriter help={help} draft={draft} disabled={pending} onWrite={writeAbout} />
            )}
          </div>
          {r.imageUrl && (
            <div className="size-14 shrink-0 overflow-hidden rounded-md border border-charcoal/10 bg-white">
              {/* The owner's own logo, shown before anything is saved. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={r.imageUrl}
                alt=""
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => {
                  const broke = r.imageUrl as string
                  setBroken((cur) => new Set(cur).add(broke))
                  toggle(r.key, false)
                }}
                className="h-full w-full object-contain p-1"
              />
            </div>
          )}
        </div>
      </li>
    )
  }

  return (
    <>
      <SheetHeader className="border-b border-charcoal/8 px-6 py-5">
        <SheetTitle className="font-headline text-xl text-brand-black">From {findings.sourceHost}</SheetTitle>
        <SheetDescription className="font-body text-sm text-charcoal-soft">
          Tick what to bring in. Anything your page already has starts unticked.
        </SheetDescription>
        {meter && meter.after > meter.before && (
          <p className="mt-2 font-subhead text-sm font-bold text-brand-black" aria-live="polite">
            Takes Your Page from {meter.before}% to {meter.after}%
          </p>
        )}
      </SheetHeader>

      <div className="flex flex-col gap-6 px-6 py-5">
        {rows.length === 0 && choices.length === 0 && (
          <p className="font-body text-sm text-brand-black">
            Your page already has everything we found on that page.
          </p>
        )}

        {(rows.length > 0 || (canWrite && (help || aboutLocked))) && (
          <fieldset className="min-w-0">
            <legend className="font-subhead text-sm font-bold text-brand-black">Details</legend>
            <ul className="mt-2 flex flex-col gap-2">
              {detailRows.map(renderRow)}
              {canWrite && !rows.some((r) => r.key === 'about') && (help || aboutLocked) && (
                <li className="rounded-lg border border-dashed border-charcoal/20 px-3 py-2.5">
                  <p className="font-subhead text-sm font-semibold text-brand-black">About</p>
                  <p className="mt-0.5 font-body text-xs text-charcoal-soft">
                    Your site has more to say than your About does now. We can write one from it for you to check.
                  </p>
                  <AboutWriter help={help} draft={draft} disabled={pending} onWrite={writeAbout} />
                </li>
              )}
            </ul>
            {canWrite && !help && aboutLocked && (
              <div className="mt-2">
                <PlanLimitNote upgradeTo="Starter">
                  Writing an About from your site is part of Starter. You can still bring in your site’s own words above.
                </PlanLimitNote>
              </div>
            )}
          </fieldset>
        )}

        {serviceRows.length > 0 && (
          <fieldset className="min-w-0">
            <legend className="font-subhead text-sm font-bold text-brand-black">Services</legend>
            <p className="mt-1 font-body text-xs text-charcoal-soft">Each one is added to your services.</p>
            <ul className="mt-2 flex flex-col gap-2">{serviceRows.map(renderRow)}</ul>
          </fieldset>
        )}

        {faqRows.length > 0 && (
          <fieldset className="min-w-0">
            <legend className="font-subhead text-sm font-bold text-brand-black">Questions</legend>
            <p className="mt-1 font-body text-xs text-charcoal-soft">Each one is added to your questions and answers.</p>
            <ul className="mt-2 flex flex-col gap-2">{faqRows.map(renderRow)}</ul>
            {options.faqNone && (
              <div className="mt-2">
                <PlanLimitNote upgradeTo="Starter">Questions and answers come with Starter.</PlanLimitNote>
              </div>
            )}
          </fieldset>
        )}

        {choices.length > 0 && (
          <fieldset className="min-w-0">
            <legend className="font-subhead text-sm font-bold text-brand-black">Photos from Your Site</legend>
            <p id={`${ids}-photo-hint`} className="mt-1 font-body text-xs text-charcoal-soft">
              {photoRoom === 0
                ? photosKept
                  ? 'Your plan’s photos are full. We’ll keep these for after you upgrade.'
                  : 'Your plan’s photos are full.'
                : roomShort
                  ? photosKept
                    ? `Your plan has room for ${photoRoom} more. Pick the ones you want most; we’ll keep the rest for after you upgrade.`
                    : `Your plan has room for ${photoRoom} more. Pick the ones you want most; the rest stay off your page.`
                  : 'Pick the ones you want. They’re added to your photos.'}
            </p>
            <p className="mt-1 font-subhead text-xs font-semibold text-brand-black" aria-live="polite">
              {roomShort ? `${photos.length} of ${photoRoom} picked` : `${photos.length} picked`}
            </p>
            <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {choices.map((p, i) => {
                const picked = photos.includes(p.url)
                const full = !picked && photosFull
                const id = `${ids}-photo-${i}`
                return (
                  <li
                    key={p.url}
                    className={cn(
                      'overflow-hidden rounded-lg border bg-white',
                      picked ? 'border-brand-black ring-1 ring-brand-black' : 'border-charcoal/15'
                    )}
                  >
                    <div
                      className={cn(
                        'aspect-[4/3] bg-charcoal/5 transition',
                        full ? 'opacity-40 grayscale' : !picked && 'opacity-70'
                      )}
                    >
                      {/* Remote images from the owner's own site, shown before anything is saved. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.url}
                        alt={p.alt ?? ''}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() => {
                          setBroken((cur) => new Set(cur).add(p.url))
                          setPhotos((cur) => cur.filter((u) => u !== p.url))
                          setCover((c) => (c === p.url ? null : c))
                        }}
                        className={cn('h-full w-full', p.kind === 'logo' ? 'object-contain p-2' : 'object-cover')}
                      />
                    </div>
                    <label
                      htmlFor={id}
                      className={cn(
                        'flex items-center gap-2 px-2 font-subhead text-xs min-h-11',
                        full ? 'cursor-not-allowed text-charcoal-soft' : 'cursor-pointer text-brand-black'
                      )}
                    >
                      <input
                        id={id}
                        type="checkbox"
                        checked={picked}
                        disabled={pending || full}
                        aria-describedby={`${ids}-photo-hint`}
                        onChange={(e) => {
                          const on = e.target.checked
                          setPhotos((cur) => (on ? [...cur, p.url] : cur.filter((u) => u !== p.url)))
                          if (!on) setCover((c) => (c === p.url ? null : c))
                        }}
                        className="size-4 shrink-0 accent-brand-black"
                      />
                      {full ? 'Plan full' : 'Bring in'}
                      <span className="sr-only">
                        {' '}photo {i + 1}
                        {p.alt ? ` (${p.alt})` : ''}
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>

            {photosFull && roomShort && (
              <div className="mt-3">
                <PlanLimitNote upgradeTo={photoPlan.upgradeTo && photoPlan.nextLimit !== photoPlan.limit ? photoPlan.upgradeTo : null}>
                  {photoPlanLine(photoPlan)}
                </PlanLimitNote>
              </div>
            )}

            {!hasCover && photos.length > 0 && (
              <div className="mt-3">
                <label htmlFor={`${ids}-cover`} className="mb-1 block font-subhead text-xs font-semibold text-charcoal-soft">
                  Your page has no banner yet. Use one as the banner?
                </label>
                <select
                  id={`${ids}-cover`}
                  value={cover ?? ''}
                  onChange={(e) => setCover(e.target.value || null)}
                  className="w-full rounded-lg border border-charcoal/20 bg-white px-3 py-2 font-body text-sm text-brand-black focus:outline-none focus:ring-2 focus:ring-amber-gold/40"
                >
                  <option value="">No, I’ll pick a banner later</option>
                  {photos.map((u) => {
                    const i = choices.findIndex((c) => c.url === u)
                    const width = choices[i]?.width ?? null
                    return (
                      <option key={u} value={u}>
                        Photo {i + 1}
                        {width !== null && width < BANNER_MIN_WIDTH ? ' (small for a banner)' : ''}
                      </option>
                    )
                  })}
                </select>
                <p className="mt-1 font-body text-xs text-charcoal-soft">
                  {coverWidth !== null && coverWidth < BANNER_MIN_WIDTH
                    ? `That photo is ${coverWidth} pixels wide, so it may look blurry across the top of your page. ${BANNER_SIZE_TIP} looks sharpest.`
                    : 'You can crop it to fit after it comes in, under Photos.'}
                </p>
              </div>
            )}

          </fieldset>
        )}

        {needsRights && (
          <label className="flex cursor-pointer items-start gap-2 font-body text-sm text-brand-black">
            <input
              id={`${ids}-rights`}
              type="checkbox"
              checked={rights}
              onChange={(e) => {
                setRights(e.target.checked)
                setError(null)
              }}
              className="mt-0.5 size-4 shrink-0 accent-brand-black"
            />
            {photos.length === 0
              ? 'I own this logo or have permission to use it.'
              : 'I own these photos or have permission to use them.'}
          </label>
        )}

        {atRisk.length > 0 && save && (
          <div className="flex gap-2 rounded-lg border px-3 py-2.5 bg-[#ECEBEF] border-[#85838A]">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-body text-sm text-brand-black">
                You have unsaved changes in {atRisk.map((c) => CARD_NAMES[c]).join(', ')}. Bringing these in replaces
                them. Save them first to keep both.
              </p>
              <button
                type="button"
                className="mt-1.5 font-subhead text-sm font-semibold text-brand-black underline underline-offset-2"
                disabled={pending}
                onClick={() => void save.saveAll({ focus: false })}
              >
                Save My Changes
              </button>
            </div>
          </div>
        )}

        <ErrorLine id={`${ids}-error`} error={error} />

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={PRIMARY} disabled={pending || nothingToSave} onClick={apply}>
            {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {pending ? 'Bringing in…' : 'Bring These In'}
          </button>
          <button
            type="button"
            className={SECONDARY}
            disabled={pending}
            onClick={() => {
              setError(null)
              setPhase({ kind: 'enter' })
            }}
          >
            Try Another Address
          </button>
        </div>
        <p className="font-body text-xs text-charcoal-soft">
          {cards.length > 0
            ? `Saves to ${[...new Set(cards.map((c) => EDIT_TABS.find((t) => t.id === tabForAnchor(c))?.label))].join(' and ')}.`
            : null}
        </p>
      </div>
    </>
  )
}

/**
 * The site's names as choices, plus "Something else" to type it. Sites write
 * their titles every which way ("Glow Salon | Hair | Atlanta"), so the owner
 * says which part is the name.
 */
function NamePicker({
  idBase,
  options,
  value,
  disabled,
  onChange,
}: {
  idBase: string
  options: string[]
  value: string
  disabled: boolean
  onChange: (value: string) => void
}) {
  const [other, setOther] = useState(options.includes(value) ? '' : value)
  const [typing, setTyping] = useState(!options.includes(value))
  const group = `${idBase}-name`
  return (
    <fieldset className="mt-1 min-w-0">
      <legend className="font-body text-xs text-charcoal-soft">Which Is Your Business Name?</legend>
      <div className="mt-1 flex flex-col gap-1">
        {options.map((option, i) => (
          <label key={option} htmlFor={`${group}-${i}`} className="flex cursor-pointer items-start gap-2 font-body text-sm text-brand-black">
            <input
              id={`${group}-${i}`}
              type="radio"
              name={group}
              checked={!typing && value === option}
              disabled={disabled}
              onChange={() => {
                setTyping(false)
                onChange(option)
              }}
              className="mt-1 size-3.5 shrink-0 accent-brand-black"
            />
            <span className="min-w-0 break-words">{option}</span>
          </label>
        ))}
        <label htmlFor={`${group}-other`} className="flex cursor-pointer items-start gap-2 font-body text-sm text-brand-black">
          <input
            id={`${group}-other`}
            type="radio"
            name={group}
            checked={typing}
            disabled={disabled}
            onChange={() => {
              setTyping(true)
              onChange(other)
            }}
            className="mt-1 size-3.5 shrink-0 accent-brand-black"
          />
          Something else
        </label>
        {typing && (
          <input
            type="text"
            aria-label="Your business name"
            value={other}
            maxLength={200}
            autoFocus
            disabled={disabled}
            onChange={(e) => {
              setOther(e.target.value)
              onChange(e.target.value)
            }}
            className="ml-5 rounded-lg border border-charcoal/20 bg-white px-3 py-1.5 font-body text-sm text-brand-black focus:outline-none focus:ring-2 focus:ring-amber-gold/40"
          />
        )}
      </div>
    </fieldset>
  )
}

type AboutDraft =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ready'; id: string; text: string; sample: boolean }
  | { kind: 'failed'; message: string }

/** Records a drafted About the owner didn't keep. Best effort: nothing to show if it fails. */
async function dropSuggestion(id: string): Promise<void> {
  const form = new FormData()
  form.set('suggestion_id', id)
  try {
    await rejectSuggestionAction(null, form)
  } catch {
    // The suggestion stays open; the About card can still record it later.
  }
}

function photoPlanLine(plan: Props['photoPlan']): string {
  const has =
    plan.limit === null
      ? 'Your plan’s photos are full.'
      : `Your plan includes ${plan.limit} ${plan.limit === 1 ? 'photo' : 'photos'}.`
  if (plan.upgradeTo && plan.nextLimit !== plan.limit) {
    return plan.nextLimit === null
      ? `${has} Upgrade to ${plan.upgradeTo} for more.`
      : `${has} Upgrade to ${plan.upgradeTo} for ${plan.nextLimit}.`
  }
  return `${has} Delete one under Photos & video to make room for another.`
}

/** "Write one from my site": the About drafted by writing help from the site's text. */
function AboutWriter({
  help,
  draft,
  disabled,
  onWrite,
}: {
  help: ReturnType<typeof useWritingHelp>
  draft: AboutDraft
  disabled: boolean
  onWrite: () => void
}) {
  if (!help) return null
  const allowance = help.allowance
  const left = allowance.state === 'ready' ? allowance.left : null
  const out = allowance.state === 'ready' && (allowance.dailyHit || left === 0)
  return (
    <div className="mt-2 flex flex-col gap-1">
      <div>
        <button
          type="button"
          className={cn(SECONDARY, 'px-3 text-xs h-11')}
          disabled={disabled || out || draft.kind === 'loading'}
          onClick={onWrite}
        >
          {draft.kind === 'loading' ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="size-3.5" aria-hidden="true" />
          )}
          {draft.kind === 'loading'
            ? 'Writing…'
            : draft.kind === 'ready'
              ? 'Write Another'
              : 'Write One from My Site'}
        </button>
      </div>
      <p className="font-body text-xs text-charcoal-soft" aria-live="polite">
        {draft.kind === 'failed'
          ? draft.message
          : out
            ? 'You’ve used your drafts for now.'
            : left !== null
              ? `Uses 1 of your ${left} ${left === 1 ? 'draft' : 'drafts'} left.`
              : 'We write it from your site’s text. Nothing is saved until you bring it in.'}
      </p>
    </div>
  )
}

function ErrorLine({ id, error }: { id: string; error: string | null }) {
  return (
    <div aria-live="polite">
      {error && (
        <p id={id} role="alert" className="font-body text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}

/** The line under a row when the page has nothing there yet. */
function nowLine(r: ImportRow): string {
  if (r.kind === 'service') return 'Adds to your services'
  if (r.kind === 'faq') return 'Adds to your questions'
  if (r.kind === 'logo') return 'No logo on your page now'
  if (r.kind === 'category') return 'No category on your page now'
  return 'Empty on your page now'
}

/** One row's fields as the form its card's action reads (ticket 398). */
function formOf(listingId: string, r: ImportRow): FormData {
  const fd = new FormData()
  fd.set('listing_id', listingId)
  for (const [k, v] of r.pairs) fd.set(k, v)
  return fd
}
