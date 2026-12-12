/**
 * Cue's per-message bounds (ticket 169; raised in ticket 256 so a search that
 * finds nothing can try again and still show close matches). Kept apart from agent.ts so the spend
 * ceiling (lib/ai/spend.ts) can price them without importing the SDK.
 */

/** Model calls one visitor message may make. */
export const CUE_MAX_CALLS = 5
/** Tools one model call may run. */
export const CUE_MAX_TOOLS_PER_CALL = 6
/** Output tokens one model call may write. */
export const CUE_MAX_TOKENS = 800
/** Characters of system prompt, tools and messages allowed into one call. */
export const CUE_INPUT_CHAR_CAP = 32_000

// ─── Shop My List (ticket 218) ───────────────────────────────────────────────

/**
 * List checks one visitor may run a day (Q6 A: free with a daily limit). The
 * founder changes it with CUE_LIST_CHECKS_PER_DAY; anything that isn't a
 * whole number from 1 to 100 keeps the default. A higher limit for members
 * is a TODO (Q6), not built.
 */
export const CUE_LIST_CHECKS_PER_DAY = 10

export function listChecksPerDay(env: Record<string, string | undefined> = process.env): number {
  const raw = env.CUE_LIST_CHECKS_PER_DAY?.trim()
  if (!raw || !/^\d{1,3}$/.test(raw)) return CUE_LIST_CHECKS_PER_DAY
  const n = Number(raw)
  return n >= 1 && n <= 100 ? n : CUE_LIST_CHECKS_PER_DAY
}

/** Lines one list check reads, the same cap as the working list (215). */
export const CUE_LIST_MAX_LINES = 30
/** Output tokens for the one call that reads the list. */
export const CUE_LIST_MAX_TOKENS = 1500
