import { PAGE_COOKIE } from '@/lib/account/shellNav'

// Which of an owner's pages this browser tab is showing (ticket 456), so the
// menu names the business on screen.
//
// Two places on purpose. The cookie is what the server reads to choose the next
// Home. The value here belongs to this tab alone: another tab can change the
// cookie, and that must not rename the menu beside a page that did not change.
//
// Only effects and click handlers call the writers, so nothing is ever kept on
// the server between visitors.

let shown: string | null = null
const listeners = new Set<() => void>()

export function subscribeShownPage(onChange: () => void): () => void {
  listeners.add(onChange)
  return () => listeners.delete(onChange)
}

export function readShownPage(): string | null {
  return shown
}

function setShown(id: string) {
  if (shown === id) return
  shown = id
  for (const onChange of [...listeners]) onChange()
}

function hasPageCookie(): boolean {
  return document.cookie.split('; ').some((c) => c.startsWith(`${PAGE_COOKIE}=`))
}

/** The owner chose this page: they picked it in the menu or opened one of its tools. */
export function rememberPage(id: string) {
  document.cookie = `${PAGE_COOKIE}=${encodeURIComponent(id)}; path=/; max-age=31536000; samesite=lax`
  setShown(id)
}

/**
 * A Home drew this page. An owner who has never chosen gets their newest page,
 * and that stays a default: saving it would pin Home to it after they add
 * another.
 */
export function showPage(id: string, newest: boolean) {
  if (newest && !hasPageCookie()) setShown(id)
  else rememberPage(id)
}
