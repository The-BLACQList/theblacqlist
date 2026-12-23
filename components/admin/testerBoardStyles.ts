// Shared look for the admin testers board (ticket 137). Status always has a
// word in the pill, so color is never the only signal.

import type { StatusKind } from '@/components/signed-in/kit/StatusPill'
import type { SpotState, WalkState } from '@/lib/tester/board'

/** Which of the four status pills each spot takes (rule 9). */
export const PILL_KIND: Record<SpotState, StatusKind> = {
  quiet: 'waiting',
  free_waiting: 'waiting',
  just_joined: 'plain',
  walking: 'plain',
  done: 'done',
  free_used: 'done',
  ended: 'plain',
}

export const SEGMENT_CLASS: Record<WalkState, string> = {
  done: 'bg-ink',
  stuck: 'bg-[#85838A]',
  next: 'bg-[#e3e2e5]',
  todo: 'bg-[#e3e2e5]',
}

/** Small text in Charcoal, darkened per the design critique. */
export const MUTED = 'text-charcoal'
