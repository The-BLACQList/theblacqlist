/**
 * The Supabase email flows that come through the /auth/confirm interstitial.
 *
 * `recovery` is the password-reset link; `signup` is the confirm-your-email
 * link (Supabase emits `email` for the same purpose from some templates, so
 * both are accepted and treated as sign-up). Both flows use token_hash +
 * verifyOtp rather than the PKCE `?code` exchange, so the link works on a
 * different device, after a mail scanner prefetches it, or on a different
 * hostname than the one that started the flow.
 *
 * `magiclink` is the emailed sign-in link (ticket 376). It has no fixed
 * landing page: once verified, the person goes where a password sign-in
 * would send them (postSignInDestination).
 */
export type ConfirmLinkType = 'recovery' | 'signup' | 'email' | 'magiclink'

export function parseConfirmLinkType(value: string | null | undefined): ConfirmLinkType | null {
  if (value === 'recovery' || value === 'signup' || value === 'email' || value === 'magiclink') {
    return value
  }
  return null
}

export function isSignUpConfirm(type: ConfirmLinkType): boolean {
  return type === 'signup' || type === 'email'
}

/**
 * Where the person lands once the token is verified and no `next` was given.
 * Not used for `magiclink`, whose landing depends on who signed in.
 */
export function defaultNextFor(type: ConfirmLinkType): string {
  return type === 'recovery' ? '/reset-password' : '/onboarding'
}

/**
 * Where a failed or malformed link sends the person. The sign-in page turns
 * the `error` code into copy that tells them what to do next.
 */
export function failureRedirectFor(type: ConfirmLinkType | null): string {
  if (type === 'recovery') return '/sign-in?error=reset_link_expired'
  if (type === 'magiclink') return '/sign-in?error=sign_in_link_expired'
  return '/sign-in?error=confirm_link_expired'
}
