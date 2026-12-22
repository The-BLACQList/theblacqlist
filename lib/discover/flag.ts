import { isFeatureEnabled } from '@/lib/env'

/**
 * Personalized Discover (ticket 441 on). It is built on the refresh's top row
 * and cards, so its own switch does nothing until that one is on too.
 */
export function discoverForYouOn(): boolean {
  return isFeatureEnabled('discoverRefresh') && isFeatureEnabled('discoverForYou')
}
