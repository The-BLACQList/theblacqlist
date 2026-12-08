import { useSyncExternalStore } from 'react'

/**
 * Cue's answer on the map (ticket 335). When the map shows the businesses
 * from a Cue answer, it says which answer and how many here, so the phone
 * sheet can offer See on Map under that answer. The map clears it when it
 * goes away, so the button never shows on another page. Memory only.
 */

export interface CueOnMap {
  /** The chat turn whose businesses the map is showing. */
  turnId: string
  count: number
}

let cueOnMap: CueOnMap | null = null
const listeners = new Set<() => void>()

export function setCueOnMap(next: CueOnMap | null): void {
  if (cueOnMap?.turnId === next?.turnId && cueOnMap?.count === next?.count) return
  cueOnMap = next
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useCueOnMap(): CueOnMap | null {
  return useSyncExternalStore(
    subscribe,
    () => cueOnMap,
    () => null
  )
}
