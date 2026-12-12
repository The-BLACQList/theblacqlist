'use client'

// Ticket 219: Reorder a Saved List, in the right column of the Shop home's
// list card (215). Drawn only for a signed-in shopper who has saved lists;
// anyone else sees nothing here. The page is cached for everyone, so the
// lists are read in the browser, and only once a session cookie is present.
// A tap shops that list again exactly as /account/lists does.

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

import {
  CARD_COPY,
  LISTS_COPY,
  LISTS_PATH,
  writeActiveList,
  type SavedListBrief,
  type SavedListItem,
} from '@/lib/marketplace/savedLists/shared'
import { createClient } from '@/lib/supabase/client'
import { writeWorkingList } from '@/lib/marketplace/workingList'
import { cn } from '@/lib/utils'

export const SHORTCUT_LISTS = 3

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'

export function SavedListsShortcut() {
  const router = useRouter()
  const [lists, setLists] = useState<SavedListBrief[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let live = true
    void (async () => {
      try {
        const { data } = await createClient().auth.getSession()
        if (!data.session) return
        const res = await fetch('/api/marketplace/lists')
        if (!res.ok) return
        const json = (await res.json()) as { data?: { lists?: SavedListBrief[] } }
        if (live) setLists(json.data?.lists ?? [])
      } catch {
        // No lists drawn: the card works without them.
      }
    })()
    return () => {
      live = false
    }
  }, [])

  if (lists.length === 0) return null

  const shop = async (id: string) => {
    setBusy(id)
    setFailed(false)
    try {
      const res = await fetch(`/api/marketplace/lists/${id}/shop`, { method: 'POST' })
      const json = (await res.json().catch(() => null)) as {
        data?: { list?: { id: string; name: string; items: SavedListItem[] } }
      } | null
      const list = json?.data?.list
      if (!res.ok || !list) throw new Error('shop')
      writeWorkingList(list.items.map((i) => i.text))
      writeActiveList(list)
      router.push('/marketplace/list')
    } catch {
      setBusy(null)
      setFailed(true)
    }
  }

  return (
    <div className="flex flex-col gap-2" data-testid="saved-lists-shortcut">
      <h3 className="font-subhead text-base font-semibold text-brand-black">{CARD_COPY.heading}</h3>
      <p className="font-body text-xs text-charcoal-soft">{CARD_COPY.reorder}</p>
      <ul className="flex flex-col gap-1">
        {lists.slice(0, SHORTCUT_LISTS).map((l) => (
          <li key={l.id}>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void shop(l.id)}
              className={cn(
                'flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border border-charcoal/15 bg-white px-3.5 text-left font-body text-sm font-semibold text-brand-black hover:border-amber disabled:opacity-60',
                focusRing
              )}
            >
              <span className="truncate">{l.name}</span>
              <span className="shrink-0 text-xs font-normal text-charcoal-soft">{LISTS_COPY.itemCount(l.itemCount)}</span>
            </button>
          </li>
        ))}
      </ul>
      {failed && (
        <p role="alert" className="font-body text-sm text-red-700">
          {LISTS_COPY.failed}
        </p>
      )}
      <Link
        href={LISTS_PATH}
        className={cn('inline-flex min-h-[44px] items-center self-start rounded-md px-1 font-body text-sm font-semibold text-amber hover:text-brand-black', focusRing)}
      >
        {CARD_COPY.seeLists}
      </Link>
    </div>
  )
}
