import type { User } from '@supabase/supabase-js'
import { safeNextOrNull } from '@/lib/services/auth/safeNext'

/**
 * Ticket 370: sign-up keeps your place.
 *
 * The confirm-email template sends every new account to /onboarding, so the
 * page someone was on when sign-up interrupted them is kept in the account's
 * user_metadata instead. Onboarding reads it when it finishes. Pure, so the
 * onboarding page and server actions can share it.
 */
export const SIGNUP_NEXT_KEY = 'signup_next'

/** Set at sign-up; cleared when the welcome email goes out after onboarding. */
export const WELCOME_PENDING_KEY = 'welcome_pending'

/** The saved same-site path, cleaned again on the way out, or null. */
export function savedSignupNext(
  user: Pick<User, 'user_metadata'> | null | undefined
): string | null {
  const raw = user?.user_metadata?.[SIGNUP_NEXT_KEY]
  return typeof raw === 'string' ? safeNextOrNull(raw) : null
}

export function isWelcomePending(user: Pick<User, 'user_metadata'> | null | undefined): boolean {
  return user?.user_metadata?.[WELCOME_PENDING_KEY] === true
}

/** Paths that mean "I'm here for my business": sign-up preselects Owner. */
const OWNER_PATHS = ['/claim', '/add-business', '/dashboard', '/for-business']

export function nextImpliesOwner(next: string | null | undefined): boolean {
  const safe = safeNextOrNull(next)
  if (!safe) return false
  const path = safe.split(/[?#]/)[0] ?? safe
  return OWNER_PATHS.some((p) => path === p || path.startsWith(`${p}/`))
}
