import { AsyncLocalStorage } from 'node:async_hooks'
import * as Sentry from '@sentry/nextjs'

/**
 * Failed page reads raise the alarm (ticket 342).
 *
 * supabase-js answers a failed read with `{ data: null, error }` and never
 * throws, so a page that falls back to "nothing to show" on an error hides
 * the fault completely. That is how the services read on every listing page
 * failed for months with no alert (ticket 341).
 *
 * `soft(part, query)` keeps the page's fallback but reports the failure:
 * - an error-level line in the Vercel logs: `[read-failed] <part> <code>`;
 * - a Sentry event, one issue per part and code, so the new-issue alert
 *   emails once rather than on every page view;
 * - the part's name in the current `collectReadErrors` run, if any, which is
 *   how the listing flow check (lib/health/flowChecks.ts) sees a part fail.
 *
 * Only the part name and the Postgres/PostgREST code are sent. Never the
 * upstream message (it can quote a filter value) and never row data.
 */

type ReadError = { code?: string | null } | null | undefined

const collector = new AsyncLocalStorage<Set<string>>()

/** Sentry hears about the same part and code at most once per window per instance. */
const SENTRY_WINDOW_MS = 10 * 60 * 1000
const lastSent = new Map<string, number>()

function codeOf(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code
  return typeof code === 'string' && /^[A-Za-z0-9_]{1,16}$/.test(code) ? code : 'unknown'
}

/** Reports a failed read. Does nothing when `error` is empty. */
export function noteReadError(part: string, error: ReadError | unknown): void {
  if (!error) return
  const code = codeOf(error)
  console.error('[read-failed]', part, code)
  collector.getStore()?.add(part)

  const key = `${part}:${code}`
  const now = Date.now()
  const last = lastSent.get(key)
  if (last !== undefined && now - last < SENTRY_WINDOW_MS) return
  lastSent.set(key, now)
  Sentry.captureMessage(`read failed: ${part}`, {
    level: 'error',
    fingerprint: ['read-failed', part, code],
    tags: { read_part: part, read_code: code },
  })
}

/**
 * Awaits a Supabase read and reports it if it failed, then hands back the
 * result unchanged so the caller's own fallback still applies. A thrown read
 * is reported and re-thrown.
 */
export function soft<T extends { error?: unknown }>(part: string, query: PromiseLike<T>): Promise<T> {
  return Promise.resolve(query).then(
    (result) => {
      noteReadError(part, result.error)
      return result
    },
    (err: unknown) => {
      noteReadError(part, err ?? { code: 'thrown' })
      throw err
    }
  )
}

/** Runs `fn` and returns the parts whose reads failed while it ran, in order. */
export async function collectReadErrors<T>(fn: () => Promise<T>): Promise<{ result: T; failed: string[] }> {
  const failed = new Set<string>()
  const result = await collector.run(failed, fn)
  return { result, failed: [...failed] }
}

/** Test hook: forget which failures Sentry already heard about. */
export function resetReadErrorsForTests(): void {
  lastSent.clear()
}
