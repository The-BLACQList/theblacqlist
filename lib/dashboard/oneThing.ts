// Ticket 367: One Thing Today (habit plan B5). One small suggestion at the top
// of Needs You on Business Home, a different one most days. No scores and no
// streaks: just the next useful step. Pure, so the tests can pin any day.
// On main (384) only the owner weekly note uses it; the Business Home card
// stays on staging/shop until the Shop ships.

import type { ChecklistInput, ChecklistItem } from '@/lib/dashboard/home'
import { POST_MAX_DAYS } from '@/lib/listings/happeningNow'
import { PHOTO_TIPS } from '@/lib/media/photoQuality'

export interface OneThing {
  key: 'step' | 'post' | 'photo'
  label: string
  detail: string
  href: string
}

export interface OneThingInput {
  pageId: string
  checklist: readonly ChecklistItem[]
  /** Posts are on and this plan can run at least one. */
  canPost: boolean
  /** The page has a live or scheduled post. */
  hasActivePost: boolean
  now: Date
}

/** Why each Business Home step matters. Shared with My Account's One Thing Today (411). */
export const STEP_WHY: Record<keyof ChecklistInput, string> = {
  cover: 'It is the first thing people see on your page and in search.',
  tagline: 'One short line that says what makes your business yours.',
  description: 'A few sentences on what you offer and who you serve.',
  contact: 'Give people a way to reach you before they visit.',
  cta: 'Pick what the main button on your page does.',
}

const DAY_MS = 86_400_000

/** Why a post. Shared with My Account's One Thing Today (411). */
export const POST_WHY = `Share a special, an event or something new. It stays on your page for up to ${POST_MAX_DAYS} days.`

/** One suggestion for today. Never empty: a photo tip is always there. */
export function oneThingToday(input: OneThingInput): OneThing {
  const day = Math.floor(input.now.getTime() / DAY_MS)
  const options: OneThing[] = []

  const step = input.checklist.find((i) => !i.done)
  if (step) {
    options.push({
      key: 'step',
      label: step.label,
      detail: STEP_WHY[step.key],
      href: `/dashboard/pages/${input.pageId}/edit`,
    })
  }

  if (input.canPost && !input.hasActivePost) {
    options.push({
      key: 'post',
      label: 'Post an Update',
      detail: POST_WHY,
      href: `/dashboard/pages/${input.pageId}/posts`,
    })
  }

  const tip = PHOTO_TIPS[day % PHOTO_TIPS.length]!
  options.push({
    key: 'photo',
    label: `Photo Tip: ${tip.title}`,
    detail: tip.text,
    href: `/dashboard/pages/${input.pageId}/media`,
  })

  return options[day % options.length]!
}
