'use client'

import { createContext, useContext, type ReactNode } from 'react'

/**
 * Ticket 430 (Signed-In Refresh): lets a client form ask whether it sits in
 * the new look. The look-new: classes cover colour and size on their own; a
 * form needs this only where the words or the structure change (a hint under
 * the label instead of a placeholder), and for dialogs, which render outside
 * the frame's data-look wrapper.
 *
 * SignedInFrame sets it. The default is off, so the same form on a public
 * page (/orders/[ref]) or in admin stays as it is today.
 */
const LookNew = createContext(false)

export function LookNewProvider({ on, children }: { on: boolean; children: ReactNode }) {
  return <LookNew.Provider value={on}>{children}</LookNew.Provider>
}

export function useLookNew(): boolean {
  return useContext(LookNew)
}
