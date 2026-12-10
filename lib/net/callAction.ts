import * as Sentry from '@sentry/nextjs'

// Ticket 356. A server action is a network request. When the phone loses its
// connection mid-call (an app switch, a dead zone), the call throws instead of
// returning, and inside startTransition that throw takes the whole page down
// to the error screen. callAction turns the throw into a message the step can
// show, so the owner stays where they were and can try again.

export const CONNECTION_LOST = "We couldn't reach The BLACQList. Check your connection and try again."
export const SOMETHING_WRONG = 'Something went wrong. Please try again.'

// What each browser says when a request never completes: Safari, Chrome,
// Firefox, React Native style polyfills, and Safari when the link drops.
const DROP_MESSAGES = new Set([
  'Load failed',
  'Failed to fetch',
  'NetworkError when attempting to fetch resource.',
  'Network request failed',
  'The network connection was lost.',
])

/** True when the error is a request that never completed, not a bug in the page. */
export function isConnectionDrop(err: unknown): boolean {
  return err instanceof TypeError && DROP_MESSAGES.has(err.message)
}

export type Called<T> = { ok: true; value: T } | { ok: false; message: string }

/**
 * Runs a server action and never throws. A dropped connection comes back as
 * CONNECTION_LOST and is not reported (it is the visitor's signal, not ours);
 * anything else comes back as SOMETHING_WRONG and is reported to Sentry.
 */
export async function callAction<T>(call: () => Promise<T>): Promise<Called<T>> {
  try {
    return { ok: true, value: await call() }
  } catch (err) {
    if (isConnectionDrop(err)) return { ok: false, message: CONNECTION_LOST }
    Sentry.captureException(err)
    return { ok: false, message: SOMETHING_WRONG }
  }
}
