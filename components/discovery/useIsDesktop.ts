'use client'

import { useSyncExternalStore } from 'react'

const DESKTOP = '(min-width: 768px)'

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(DESKTOP)
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}

/** md and up. False on the server, which is fine: a sheet only opens in the browser. */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(DESKTOP).matches,
    () => false
  )
}
