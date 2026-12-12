'use client'

// Ticket 215: the list card that opens the Shop home (R7-1 B, founder
// 2026-12-11). The shopper types or pastes their list; it's kept on this
// device as the working list (lib/marketplace/workingList.ts), so it survives
// a reload and items added on a product page (217) show up here.
//
// Shop My List, the Try chips and Chat with Cue Instead show with
// FEATURE_AI_ASSISTANT on (218). Shop My List saves the box first, then opens
// /marketplace/list, which checks the list. With the flag off the card is the
// working list alone, with no Cue mark and no AI note. The right side holds
// Reorder a Saved List (219) for a signed-in shopper with saved lists, then
// Chat with Cue Instead.

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

import { SavedListsShortcut } from '@/components/marketplace/home/SavedListsShortcut'
import { GoldBrandMark } from '@/components/ui/gold-brand-mark'
import { setAssistantOpen } from '@/lib/assistant/store'
import {
  countListLines,
  QUICK_STARTS,
  WORKING_LIST_MAX_LINES,
  clearWorkingList,
  writeWorkingList,
} from '@/lib/marketplace/workingList'
import { useWorkingList } from '@/lib/marketplace/useWorkingList'
import { cn } from '@/lib/utils'

export const CUE_AI_NOTE = 'Cue uses AI to answer from our listings and can get things wrong.'

const SAVE_DELAY_MS = 400

/** "3 of 30 lines saved on this device" */
export function listCountLine(lines: number): string {
  if (lines === 0) return 'Your list stays on this device.'
  return `${lines} of ${WORKING_LIST_MAX_LINES} ${lines === 1 ? 'line' : 'lines'} saved on this device`
}

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'

export function ShopListCard({ cueReady }: { cueReady: boolean }) {
  const lines = useWorkingList()
  const router = useRouter()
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

  const fill = (next: readonly string[]) => {
    pending.current = null
    if (timer.current) clearTimeout(timer.current)
    const kept = writeWorkingList(next)
    setText(kept.join('\n'))
  }

  const shown = text ?? lines.join('\n')
  const typedLines = countListLines(shown)
  const over = typedLines > WORKING_LIST_MAX_LINES

  return (
    <section
      aria-labelledby="shop-list-heading"
      data-testid="shop-list-card"
      className={cn(
        'rounded-2xl bg-white p-4 ring-1 ring-charcoal/10 sm:p-6',
        cueReady && 'lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-7'
      )}
    >
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {cueReady && (
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-black">
              <GoldBrandMark className="size-5" title="Cue" />
            </span>
          )}
          <h2 id="shop-list-heading" className="font-headline text-xl text-brand-black md:text-2xl">
            {cueReady ? 'Shop My List' : 'Your List'}
          </h2>
          <p className="font-body text-sm text-charcoal-soft">
            {cueReady
              ? 'Type it the way you would on paper. Cue does the looking.'
              : 'Type it the way you would on paper.'}
          </p>
        </div>

        <label htmlFor="shop-list" className="font-body text-[15px] font-semibold text-brand-black">
          What&apos;s on Your List?
        </label>
        <textarea
          id="shop-list"
          name="list"
          rows={3}
          value={shown}
          onChange={(e) => onChange(e.target.value)}
          onBlur={flush}
          placeholder="eggs, hot sauce, ground turkey, shea butter, a birthday card"
          aria-describedby="shop-list-count"
          className="w-full resize-y rounded-xl border border-charcoal/30 bg-white p-3.5 font-body text-base leading-normal text-brand-black placeholder:text-charcoal-soft focus-visible:border-amber focus-visible:outline-2 focus-visible:outline-amber"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p id="shop-list-count" className="font-body text-xs tabular-nums text-charcoal-soft">
            {over ? `Your list keeps the first ${WORKING_LIST_MAX_LINES} lines.` : listCountLine(lines.length)}
          </p>
          {shown.trim() !== '' && (
            <button
              type="button"
              onClick={() => {
                clearWorkingList()
                setText('')
              }}
              className={cn(
                'inline-flex min-h-[44px] items-center rounded-md px-2 font-body text-sm font-semibold text-charcoal-soft hover:text-brand-black',
                focusRing
              )}
            >
              Clear List
            </button>
          )}
        </div>

        {cueReady && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="shop-my-list"
                onClick={() => {
                  flush()
                  router.push('/marketplace/list')
                }}
                className={cn(
                  'inline-flex min-h-[52px] w-full items-center justify-center rounded-xl bg-amber px-7 font-body text-base font-semibold text-white hover:bg-brand-black sm:w-auto',
                  focusRing
                )}
              >
                Shop My List
              </button>
              <span className="ml-1 font-body text-sm text-charcoal-soft">Try:</span>
              {QUICK_STARTS.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => fill(q.lines)}
                  className={cn(
                    'inline-flex min-h-[44px] items-center rounded-full border border-charcoal/15 bg-white px-3.5 font-body text-[13px] font-medium text-brand-black hover:border-amber',
                    focusRing
                  )}
                >
                  {q.label}
                </button>
              ))}
            </div>
            <p className="font-body text-xs text-charcoal-soft">{CUE_AI_NOTE}</p>
          </>
        )}
      </div>

      {cueReady && (
        <div className="mt-5 flex flex-col gap-2 border-t border-charcoal/10 pt-4 lg:mt-0 lg:border-l lg:border-t-0 lg:pl-7 lg:pt-0">
          <SavedListsShortcut />
          <button
            type="button"
            onClick={() => setAssistantOpen(true)}
            className={cn(
              'inline-flex min-h-[44px] items-center self-start rounded-md px-1 font-body text-sm font-semibold text-amber hover:text-brand-black',
              focusRing
            )}
          >
            Chat with Cue Instead
          </button>
        </div>
      )}
    </section>
  )
}
