/**
 * Saves a value that can change faster than it saves (ticket 444: three quick
 * taps on the interest chips). One save at a time, always the newest value, so
 * an older answer can never undo a newer tap. If the newest value fails, `back`
 * gets the last one that did save. Until then a failed older one is just skipped.
 */
export function latestSaver<T>(
  first: T,
  save: (value: T) => Promise<{ error: string } | { success: true }>,
  on: { saved: () => void; back: (value: T, error: string) => void }
): (value: T) => Promise<void> {
  let saved = first
  let wanted = first
  let busy = false

  return async (value) => {
    wanted = value
    if (busy) return
    busy = true
    while (wanted !== saved) {
      const sending = wanted
      const result = await save(sending).catch(() => ({ error: 'That didn’t save. Please try again.' }))
      if (!('error' in result)) {
        saved = sending
        if (wanted === sending) on.saved()
      } else if (wanted === sending) {
        wanted = saved
        on.back(saved, result.error)
      }
    }
    busy = false
  }
}
