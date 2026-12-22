/**
 * Ticket 370: a Save that sign-in (or sign-up) interrupted finishes on its own.
 *
 * Signed out, a Save tap goes to sign-in with a `next` that points back at the
 * same page plus `?pending_save=<listing id>`. Back on that page, signed in,
 * the matching Save button saves once and the param is removed from the URL.
 *
 * The browser also keeps a short-lived marker. A save only happens when both
 * agree, so a link someone else sends you can never save a listing for you.
 * (It also means a confirm email opened on another device lands on the
 * listing without saving it; one tap finishes the job there.)
 *
 * Browser-only helpers; every function is safe to call during SSR and does
 * nothing there.
 */

export const PENDING_SAVE_PARAM = 'pending_save'
const STORAGE_KEY = 'bl_pending_save'
/** Long enough to confirm an email and finish onboarding. */
export const PENDING_SAVE_MAX_AGE_MS = 24 * 60 * 60 * 1000
const SAVED_EVENT = 'bl:saved-change'

type Marker = { id: string; at: number }

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

/** The page to come back to: this one, with `pending_save` set. */
export function pendingSaveReturnPath(
  location: Pick<Location, 'pathname' | 'search' | 'hash'>,
  listingId: string
): string {
  const params = new URLSearchParams(location.search)
  params.set(PENDING_SAVE_PARAM, listingId)
  return `${location.pathname}?${params.toString()}${location.hash}`
}

/** The sign-in URL for a signed-out Save tap. Records the marker first. */
export function signInForSave(listingId: string): string {
  const marker: Marker = { id: listingId, at: Date.now() }
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(marker))
  } catch {
    // Private mode or full storage: sign-in still brings them back here.
  }
  const next = pendingSaveReturnPath(window.location, listingId)
  return `/sign-in?next=${encodeURIComponent(next)}&action=save&listing_id=${encodeURIComponent(listingId)}`
}

/**
 * True exactly once, for the button whose listing the URL and the marker both
 * name, within {@link PENDING_SAVE_MAX_AGE_MS}. Consumes the marker and tidies
 * the URL either way, so a refresh or a second button never saves twice.
 */
export function claimPendingSave(listingId: string, now = Date.now()): boolean {
  if (typeof window === 'undefined') return false
  const url = new URL(window.location.href)
  if (url.searchParams.get(PENDING_SAVE_PARAM) !== listingId) return false

  const store = storage()
  let marker: Marker | null = null
  try {
    const raw = store?.getItem(STORAGE_KEY)
    marker = raw ? (JSON.parse(raw) as Marker) : null
  } catch {
    marker = null
  }

  // Tidy the URL whatever happens: the param has done its job.
  url.searchParams.delete(PENDING_SAVE_PARAM)
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)

  const ok =
    !!marker &&
    marker.id === listingId &&
    typeof marker.at === 'number' &&
    now - marker.at >= 0 &&
    now - marker.at <= PENDING_SAVE_MAX_AGE_MS
  if (ok) store?.removeItem(STORAGE_KEY)
  return ok
}

/**
 * A listing page can show up to three Save buttons for the same listing. When
 * one changes, the others follow, so a hidden button saving never leaves the
 * visible one saying "Save".
 */
export function announceSavedChange(listingId: string, saved: boolean): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(SAVED_EVENT, { detail: { listingId, saved } }))
}

export function onSavedChange(listingId: string, handler: (saved: boolean) => void): () => void {
  return onAnySavedChange((id, saved) => {
    if (id === listingId) handler(saved)
  })
}

/** Every listing's change, for a list that keeps its own set of saved ids (ticket 436). */
export function onAnySavedChange(handler: (listingId: string, saved: boolean) => void): () => void {
  const listener = (e: Event) => {
    const detail = (e as CustomEvent<{ listingId: string; saved: boolean }>).detail
    if (detail) handler(detail.listingId, detail.saved)
  }
  window.addEventListener(SAVED_EVENT, listener)
  return () => window.removeEventListener(SAVED_EVENT, listener)
}
