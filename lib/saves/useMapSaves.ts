'use client'

import { useEffect, useState } from 'react'
import {
  announceSavedChange,
  claimPendingSave,
  onAnySavedChange,
  PENDING_SAVE_PARAM,
} from '@/lib/saves/pendingSave'

const NONE: ReadonlySet<string> = new Set()

/**
 * Saves on the map (ticket 436). The map's list is cached for everyone and its
 * cards come and go as the map moves, so the list keeps the saved ids itself:
 * read once, then kept in step with every Save button on the page.
 *
 * It also finishes a Save that sign-in interrupted. The card for that business
 * may not be drawn when the visitor comes back, so the button can't do it.
 */
export function useMapSaves(enabled: boolean, marks: boolean) {
  const [saved, setSaved] = useState(NONE)
  const [justSaved, setJustSaved] = useState(false)

  useEffect(() => {
    if (!enabled) return
    return onAnySavedChange((id, on) =>
      setSaved((now) => {
        if (now.has(id) === on) return now
        const next = new Set(now)
        if (on) next.add(id)
        else next.delete(id)
        return next
      })
    )
  }, [enabled])

  useEffect(() => {
    if (!enabled) return
    const timer = setTimeout(() => {
      const id = new URL(window.location.href).searchParams.get(PENDING_SAVE_PARAM)
      if (!id || !claimPendingSave(id)) return
      fetch('/api/saves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listing_id: id }),
      })
        .then((res) => {
          if (!res.ok) return
          announceSavedChange(id, true)
          setJustSaved(true)
        })
        .catch(() => {})
    }, 0)
    return () => clearTimeout(timer)
  }, [enabled])

  useEffect(() => {
    if (!marks) return
    const stop = new AbortController()
    fetch('/api/saves/ids', { signal: stop.signal })
      .then((res) => (res.ok ? (res.json() as Promise<{ ids: string[] }>) : null))
      // Announced, so cards already drawn fill in too. No marks on a failure.
      .then((body) => body?.ids.forEach((id) => announceSavedChange(id, true)))
      .catch(() => {})
    return () => stop.abort()
  }, [marks])

  return { saved, justSaved, closeJustSaved: () => setJustSaved(false) }
}
