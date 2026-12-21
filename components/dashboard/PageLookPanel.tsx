'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertCircle, Check, ExternalLink, Lock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { LOOK_NAMES, PAGE_LOOKS, type PageLook } from '@/lib/entity-page/category-sections'
import { setPageLookAction } from '@/lib/actions/dashboard/setPageLook'

/** What each look is, in the owner's words (founder pick 1A, 2026-12-06). */
const LOOK_TEXT: Record<PageLook, string> = {
  cover: 'One wide cover photo with the name on it. Best when the place is the draw.',
  split:
    'Name, one line and a button beside a photo, then a numbers strip. Best when people hire you. On phones the photo sits on top.',
  photo: 'The work up top in a photo grid, name underneath. Best when the work sells itself.',
}

/** A small drawing of each look's top: photo blocks in grey, the name in black. */
function LookSketch({ look }: { look: PageLook }) {
  const photo = 'fill-charcoal/25'
  const ink = 'fill-brand-black'
  const line = 'fill-charcoal/40'
  return (
    <svg viewBox="0 0 120 72" className="w-full rounded-md bg-charcoal/[0.04]" aria-hidden="true">
      {look === 'cover' && (
        <>
          <rect x="0" y="0" width="120" height="44" className={photo} />
          <rect x="10" y="34" width="62" height="32" rx="2" className="fill-white" />
          <rect x="16" y="40" width="40" height="6" className={ink} />
          <rect x="16" y="50" width="48" height="3" className={line} />
          <rect x="16" y="57" width="20" height="5" rx="1" className="fill-amber" />
        </>
      )}
      {look === 'split' && (
        <>
          <rect x="8" y="12" width="44" height="7" className={ink} />
          <rect x="8" y="24" width="40" height="3" className={line} />
          <rect x="8" y="32" width="20" height="5" rx="1" className={ink} />
          <rect x="8" y="48" width="10" height="6" className={ink} />
          <rect x="22" y="48" width="10" height="6" className={ink} />
          <rect x="36" y="48" width="10" height="6" className={ink} />
          <rect x="62" y="0" width="58" height="72" className={photo} />
        </>
      )}
      {look === 'photo' && (
        <>
          <rect x="70" y="0" width="50" height="46" className={photo} />
          <rect x="0" y="50" width="36" height="22" className={photo} />
          <rect x="38" y="50" width="30" height="22" className={photo} />
          <rect x="70" y="50" width="50" height="22" className={photo} />
          <rect x="8" y="10" width="52" height="12" className={ink} />
          <rect x="8" y="28" width="38" height="3" className={line} />
          <rect x="8" y="36" width="20" height="5" rx="1" className={ink} />
        </>
      )}
    </svg>
  )
}

/**
 * Choose Your Look (ticket 325): the look for the top of the full page, beside
 * the banner in the editor. Starter and up pick and save; Free sees the three
 * looks locked with the way up. The sections below the top stay the
 * category's (ticket 324), so the panel says what they are.
 */
export interface PageLookProp {
  /** The saved look, or null (the suggested look shows). */
  saved: PageLook | null
  /** The look the page's category suggests. */
  suggested: PageLook
  /** "Food & Dining": the category group the suggestion is for. */
  categoryName: string
  /** The page's sections, in order. */
  sections: string[]
  /** Starter and up; below, the looks show locked. */
  canChoose: boolean
  /** The page's own address; Preview Page opens it in the picked look. */
  previewUrl?: string | null
}

export function PageLookPanel({
  listingId,
  saved,
  suggested,
  categoryName,
  sections,
  canChoose,
  previewUrl,
}: PageLookProp & { listingId: string }) {
  const router = useRouter()
  const [picked, setPicked] = useState<PageLook>(saved ?? suggested)
  const [current, setCurrent] = useState<PageLook | null>(saved)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const [saving, startSaving] = useTransition()
  const shown = current ?? suggested
  const changed = picked !== shown

  const save = () => {
    setNote(null)
    startSaving(async () => {
      const res = await setPageLookAction({ listingId, look: picked })
      if (!res.ok) {
        setNote({ ok: false, text: res.error })
        return
      }
      setCurrent(picked)
      setNote({ ok: true, text: `Saved. Your page now shows ${LOOK_NAMES[picked]}.` })
      router.refresh()
    })
  }

  return (
    <section
      className="rounded-lg border border-charcoal/10 p-4"
      aria-labelledby="page-look-h"
      data-page-look-panel={canChoose ? 'open' : 'locked'}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 id="page-look-h" className="font-subhead text-sm font-semibold text-brand-black">
          Page Look
        </h3>
        <span className="rounded-full border border-charcoal/15 px-2 py-0.5 font-subhead text-sm text-charcoal">
          Starter
        </span>
      </div>
      <p className="mt-1 font-body text-sm text-charcoal">
        How the top of your page looks. Your sections come from your category: {sections.join(', ')}
        .
      </p>

      {!canChoose && (
        <p className="mt-2 font-body text-sm text-charcoal" data-page-look-locked="">
          <Lock className="mr-1 inline size-3.5 align-[-2px]" aria-hidden="true" />
          <strong className="font-semibold text-brand-black">Comes with Starter.</strong> Pick a
          look for your full page, made for your category.{' '}
          <Link
            href={`/dashboard/upgrade?page=${listingId}`}
            className="underline underline-offset-2 hover:text-brand-black"
          >
            See Plans
          </Link>
        </p>
      )}

      <div
        role="radiogroup"
        aria-labelledby="page-look-h"
        className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3"
      >
        {PAGE_LOOKS.map((look) => {
          const on = canChoose && picked === look
          return (
            <button
              key={look}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={!canChoose || saving}
              onClick={() => setPicked(look)}
              data-look-card={look}
              className={cn(
                'flex flex-col gap-2 rounded-lg border p-3 text-left transition-colors',
                on
                  ? 'border-brand-black ring-1 ring-brand-black'
                  : 'border-charcoal/15 hover:border-charcoal/40',
                !canChoose && 'cursor-not-allowed opacity-80 hover:border-charcoal/15'
              )}
            >
              <LookSketch look={look} />
              <span className="flex items-center justify-between gap-2">
                <span className="font-subhead text-sm font-semibold text-brand-black">
                  {LOOK_NAMES[look]}
                </span>
                {on && <Check className="size-4 shrink-0 text-amber" aria-hidden="true" />}
              </span>
              {look === suggested && (
                <span
                  className="self-start rounded-full bg-amber/10 px-2 py-0.5 font-subhead text-sm text-amber"
                  data-look-suggested=""
                >
                  Suggested for {categoryName}
                </span>
              )}
              <span className="font-body text-sm text-charcoal">{LOOK_TEXT[look]}</span>
            </button>
          )
        })}
      </div>

      {canChoose && (
        <>
          <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
            {previewUrl && (
              <a
                href={`${previewUrl}${previewUrl.includes('?') ? '&' : '?'}look=${picked}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-4 font-subhead text-sm font-semibold text-charcoal hover:bg-charcoal/5 look-new:h-11"
              >
                Preview Page <ExternalLink className="size-3.5" aria-hidden="true" />
              </a>
            )}
            <button
              type="button"
              onClick={save}
              disabled={saving || !changed}
              className="inline-flex h-9 items-center rounded-lg bg-brand-black px-4 font-subhead text-sm font-semibold text-white hover:bg-charcoal disabled:opacity-50 look-new:h-11"
            >
              {saving ? 'Saving…' : 'Save Look'}
            </button>
          </div>
          {note ? (
            <p
              role={note.ok ? 'status' : 'alert'}
              className={cn(
                'mt-2 flex items-center gap-1.5 font-body text-sm',
                note.ok ? 'text-charcoal' : 'text-red-700'
              )}
            >
              {note.ok ? (
                <Check className="size-4 shrink-0 text-amber" aria-hidden="true" />
              ) : (
                <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
              )}
              {note.text}
            </p>
          ) : (
            current === null && (
              <p className="mt-2 font-body text-sm text-charcoal-soft">
                Nothing saved yet means the suggested look shows.
              </p>
            )
          )}
        </>
      )}
    </section>
  )
}
