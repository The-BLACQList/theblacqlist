import { canAccess } from '@/lib/stripe/features'
import { PAGE_LOOKS, type Family, type PageLook } from './category-sections'

/**
 * Choose Your Look (ticket 325, founder picks 1A and 4A, 2026-12-06).
 *
 * A Starter, Growth or Premium owner picks one of three looks for the top of
 * their full page: Big Cover, Side by Side or Photo First. The sections below
 * stay the category's (ticket 324). Nothing saved means the family's suggested
 * look.
 *
 * Below Starter the saved pick is ignored, not deleted: an owner who drops to
 * Free and comes back gets their look back. A value the app doesn't know (or
 * no `page_look` column yet, before the migration) also means the suggested
 * look, so the page never breaks on it.
 */

export function isPageLook(v: unknown): v is PageLook {
  return typeof v === 'string' && (PAGE_LOOKS as readonly string[]).includes(v)
}

/** Whether this plan can pick a look (Starter and up). */
export function canChooseLook(tier: string | null | undefined): boolean {
  return canAccess(tier ?? null, 'choose_page_look')
}

/** The look a page shows. */
export function resolveLook({
  pageLook,
  tier,
  family,
}: {
  pageLook: unknown
  tier: string | null | undefined
  family: Pick<Family, 'look'>
}): PageLook {
  if (isPageLook(pageLook) && canChooseLook(tier)) return pageLook
  return family.look
}
