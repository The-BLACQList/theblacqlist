// Ticket 352: Back returns you to where you were on the map. The camera is
// kept in sessionStorage (this tab only, gone when the tab closes) beside the
// address it belongs to. A map reached by Back or Forward on that same
// address opens there; any other visit opens as before (its city, or the
// whole country). The camera is never sent anywhere.

const KEY = 'map:camera'

/** A Back that landed more than this long ago is a stale record, not this visit. */
const BACK_WINDOW_MS = 30_000

export interface SavedCamera {
  /** The map's address (path and query) without `focus`. */
  address: string
  center: [number, number]
  zoom: number
}

/** The map's address as the memory keys it: `focus` is a one-off and never counts. */
export function cameraAddress(pathname: string, search: string): string {
  const params = new URLSearchParams(search)
  params.delete('focus')
  const qs = params.toString()
  return qs ? `${pathname}?${qs}` : pathname
}

/** The camera saved for this address, or null. Bad or old data reads as nothing. */
export function parseCamera(raw: string | null, address: string): SavedCamera | null {
  if (!raw) return null
  try {
    const saved = JSON.parse(raw) as Partial<SavedCamera>
    const [lng, lat] = Array.isArray(saved.center) ? saved.center : []
    if (
      saved.address !== address ||
      typeof lng !== 'number' ||
      typeof lat !== 'number' ||
      typeof saved.zoom !== 'number' ||
      ![lng, lat, saved.zoom].every(Number.isFinite)
    )
      return null
    return { address, center: [lng, lat], zoom: saved.zoom }
  } catch {
    return null
  }
}

export function saveCamera(camera: SavedCamera): void {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(camera))
  } catch {
    // Private mode or a full store: the map just opens as it always did.
  }
}

export function readCamera(address: string): SavedCamera | null {
  try {
    return parseCamera(window.sessionStorage.getItem(KEY), address)
  } catch {
    return null
  }
}

/**
 * Whether this visit came by Back or Forward. In the app, popstate fires
 * before the map mounts, so the last one is noted here with its address. When
 * the page is ready at once, React draws it inside the popstate event itself,
 * before the listener below gets its turn, so the event under way counts too
 * (ticket 446). A whole-page Back (the page loaded fresh) says so in its
 * navigation entry.
 * Asking twice gives the same answer (React may mount twice in development).
 */
let lastPop: { address: string; at: number } | null = null

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    lastPop = { address: cameraAddress(location.pathname, location.search), at: Date.now() }
  })
}

export function cameBack(address: string, now = Date.now()): boolean {
  if (globalThis.event?.type === 'popstate') return cameraAddress(location.pathname, location.search) === address
  if (lastPop) return lastPop.address === address && now - lastPop.at < BACK_WINDOW_MS
  const nav = performance.getEntriesByType?.('navigation')[0] as
    | PerformanceNavigationTiming
    | undefined
  if (nav?.type !== 'back_forward') return false
  try {
    const url = new URL(nav.name)
    return cameraAddress(url.pathname, url.search) === address
  } catch {
    return false
  }
}
