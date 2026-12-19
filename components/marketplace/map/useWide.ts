'use client'

import { useSyncExternalStore } from 'react'

// 1024px and up: the store map's card floats over the map instead of opening
// as a bottom sheet. Moved here from 217's StoresMap (ticket 406).

const WIDE = '(min-width: 1024px)'

function subscribe(onChange: () => void): () => void {
  const mq = window.matchMedia(WIDE)
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}

export function useWide(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(WIDE).matches,
    () => false
  )
}
