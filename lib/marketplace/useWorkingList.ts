'use client'

// Ticket 215: the working list in React. Its own file so lib/marketplace/
// workingList.ts stays free of React and server pages can read its constants.

import { useSyncExternalStore } from 'react'

import { emptyWorkingList, readWorkingList, subscribeWorkingList } from './workingList'

/** Empty on the server and on the first paint, then the device's list. */
export function useWorkingList(): readonly string[] {
  return useSyncExternalStore(subscribeWorkingList, readWorkingList, emptyWorkingList)
}
