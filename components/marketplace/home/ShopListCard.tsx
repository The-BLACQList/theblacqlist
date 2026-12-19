'use client'

// Ticket 215: the list card that opens the Shop home. The shopper types or
// pastes their list; it's kept on this device as the working list
// (lib/marketplace/workingList.ts), so it survives a reload and items added on
// a product page (217) show up here.
//
// Ticket 404 (round 8b, founder 2026-12-18) slims it to one compact card:
// "Paste Your List.", the list box and the amber Shop My List button with the
// Cue mark, then one line with Your Lists · {N} for a signed-in shopper with
// saved lists (219) and Chat With Cue Instead, then the line count and the AI
// note as one small paragraph. Tight enough that a phone sees a price above
// the fold; the links keep 44px tap targets.
// No Try chips. Shop My List saves the box first, then opens /marketplace/list.
// With FEATURE_AI_ASSISTANT off the card is the working list alone, with no
// Cue mark and no AI note.

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

import { GoldBrandMark } from '@/components/ui/gold-brand-mark'
import { setAssistantOpen } from '@/lib/assistant/store'
import { LISTS_PATH, type SavedListBrief } from '@/lib/marketplace/savedLists/shared'
import { countListLines, WORKING_LIST_MAX_LINES, clearWorkingList, writeWorkingList } from '@/lib/marketplace/workingList'
import { useWorkingList } from '@/lib/marketplace/useWorkingList'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'

import { LIST_CARD } from './copy'

export const CUE_AI_NOTE = 'Cue uses AI to answer from our listings and can get things wrong.'

const SAVE_DELAY_MS = 400

/** "3 of 30 lines saved on this device." */
export function listCountLine(lines: number): string {
  if (lines === 0) return 'Your list stays on this device.'
  return `${lines} of ${WORKING_LIST_MAX_LINES} ${lines === 1 ? 'line' : 'lines'} saved on this device.`
}

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'
const lineLink = cn(
  'inline-flex min-h-[44px] items-center rounded-md px-1 font-body text-sm font-semibold text-amber hover:text-brand-black',
  focusRing
)

/** How many saved lists a signed-in shopper has; 0 signed out. Read in the browser: the page is cached for everyone. */
function useSavedListCount(): number {
  const [count, setCount] = useState(0)
  useEffect(() => {
    let live = true
    void (async () => {
      try {
        const { data } = await createClient().auth.getSession()
        if (!data.session) return
        const res = await fetch('/api/marketplace/lists')
        if (!res.ok) return
        const json = (await res.json()) as { data?: { lists?: SavedListBrief[] } }
        if (live) setCount(json.data?.lists?.length ?? 0)
      } catch {
        // No count drawn: the card works without it.
      }
    })()
    return () => {
      live = false
    }
  }, [])
  return count
}

export function ShopListCard({ cueReady }: { cueReady: boolean }) {
  const lines = useWorkingList()
  const router = useRouter()
  const savedLists = useSavedListCount()
  // null until the shopper types: until then the box shows the stored list.
  const [text, setText] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pending = useRef<string | null>(null)

  const flush = () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    if (pending.current === null) return
    writeWorkingList(pending.current.split('\n'))
    pending.current = null
  }

  useEffect(() => flush, [])

  const onChange = (value: string) => {
    setText(value)
    pending.current = value
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(flush, SAVE_DELAY_MS)
  }

  const shown = text ?? lines.join('\n')
  const typedLines = countListLines(shown)
  const over = typedLines > WORKING_LIST_MAX_LINES

  return (
    <section
      aria-labelledby="shop-list-heading"
      data-testid="shop-list-card"
      className="flex flex-col gap-2.5 rounded-2xl bg-white p-4 ring-1 ring-charcoal/10 sm:p-5"
    >
      <h2 id="shop-list-heading" className="font-headline text-xl text-brand-black md:text-2xl">
        {cueReady ? LIST_CARD.title : LIST_CARD.titleNoCue}
      </h2>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
        <label htmlFor="shop-list" className="sr-only">
          {LIST_CARD.label}
        </label>
        <textarea
          id="shop-list"
          name="list"
          rows={2}
          value={shown}
          onChange={(e) => onChange(e.target.value)}
          onBlur={flush}
          placeholder="eggs, hot sauce, ground turkey, shea butter, a birthday card"
          aria-describedby="shop-list-count"
          className="min-w-0 flex-1 resize-y rounded-xl border border-charcoal/30 bg-white px-3.5 py-2 font-body text-base leading-snug sm:py-2.5 sm:leading-normal text-brand-black placeholder:text-charcoal-soft focus-visible:border-amber focus-visible:outline-2 focus-visible:outline-amber"
        />
        {cueReady && (
          <button
            type="button"
            data-testid="shop-my-list"
            onClick={() => {
              flush()
              router.push('/marketplace/list')
            }}
            className={cn(
              'inline-flex min-h-12 shrink-0 items-center sm:min-h-[52px] justify-center gap-2.5 rounded-xl bg-amber px-6 font-body text-base font-semibold text-white hover:bg-brand-black',
              focusRing
            )}
          >
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-black" aria-hidden="true">
              <GoldBrandMark className="size-4" />
            </span>
            {LIST_CARD.shop}
          </button>
        )}
      </div>

      {(cueReady || shown.trim() !== '') && (
        <div className="-my-2 flex flex-wrap items-center gap-x-3">
          {shown.trim() !== '' && (
            <button
              type="button"
              onClick={() => {
                clearWorkingList()
                setText('')
              }}
              className={cn(
                'inline-flex min-h-[44px] items-center rounded-md px-1 font-body text-sm font-semibold text-charcoal-soft hover:text-brand-black',
                focusRing
              )}
            >
              Clear List
            </button>
          )}
          {cueReady && (
            <>
              {savedLists > 0 && (
                <Link href={LISTS_PATH} data-testid="your-lists-link" className={lineLink}>
                  {LIST_CARD.yourLists(savedLists)}
                </Link>
              )}
              <button type="button" onClick={() => setAssistantOpen(true)} className={lineLink}>
                {LIST_CARD.chat}
              </button>
            </>
          )}
        </div>
      )}

      <p className="font-body text-xs text-charcoal-soft">
        <span id="shop-list-count" className="tabular-nums">
          {over ? `Your list keeps the first ${WORKING_LIST_MAX_LINES} lines.` : listCountLine(lines.length)}
        </span>
        {cueReady && ` ${CUE_AI_NOTE}`}
      </p>
    </section>
  )
}
