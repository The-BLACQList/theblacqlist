'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import {
  defaultNextFor,
  failureRedirectFor,
  parseConfirmLinkType,
} from '@/lib/services/auth/confirmLink'
import { safeNext } from '@/lib/services/auth/safeNext'
import { postSignInDestination } from '@/lib/services/auth/onboarding'
import { ownsAnyPage } from '@/lib/messaging/loaders'

// Confirms a password-reset (recovery) or sign-up (signup/email) link via
// token_hash + verifyOtp. Unlike the PKCE `?code` exchange, verifyOtp needs NO
// per-browser code_verifier cookie, so the link works even when the email is
// opened on a different device than the one that started the flow, or lands on
// a different hostname (a Vercel preview alias vs. its deployment URL).
// Verification runs only on this POST (the Continue button), so email
// link-scanners that prefetch the URL with a GET can't consume the one-time
// token. See lib/services/auth/confirmLink.ts for the type → destination map.
export async function confirmOtpAction(formData: FormData): Promise<void> {
  const tokenHash = formData.get('token_hash')?.toString() ?? ''
  const type = parseConfirmLinkType(formData.get('type')?.toString())
  const nextRaw = formData.get('next')?.toString() ?? null

  if (!tokenHash || !type) {
    redirect(failureRedirectFor(type))
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash })

  if (error || !data.user) {
    redirect(failureRedirectFor(type))
  }

  // Ticket 376: an emailed sign-in link lands where a password sign-in would
  // (signIn.ts): `next` if safe, else onboarding, Business Home or Account.
  if (type === 'magiclink') {
    const ownsPages = await ownsAnyPage(supabase, data.user.id).catch(() => false)
    redirect(postSignInDestination(nextRaw, data.user, ownsPages))
  }

  // Ticket 305: only a path on this site (no `/\host`, `//host` or scheme).
  redirect(safeNext(nextRaw, defaultNextFor(type)))
}
