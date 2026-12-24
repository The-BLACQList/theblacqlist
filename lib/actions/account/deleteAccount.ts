'use server'

import { redirect } from 'next/navigation'

import { clearPrivateRecords } from '@/lib/services/account/privateRecords'
import { cancelPlansForDeletedAccount } from '@/lib/services/billing/accountDeletion'
import { createClient, createServiceClient } from '@/lib/supabase/server'

type DeleteAccountState = { error: string } | null

/** Postgres and PostgREST codes for "no such table": the import isn't set up here yet. */
const NO_TABLE = new Set(['42P01', 'PGRST205'])

/** Best effort: a failure is logged and never blocks the deletion. */
async function deleteHeldFinds(service: ReturnType<typeof createServiceClient>, userId: string) {
  const { data: pages, error: pagesErr } = await service.from('listings').select('id').eq('owner_user_id', userId)
  if (pagesErr) {
    console.error('[deleteAccount] kept import finds: pages lookup failed:', pagesErr)
    return
  }
  const ids = (pages ?? []).map((p) => p.id)
  if (ids.length === 0) return
  // Not in the generated types until its migration is on production.
  const { error } = await service
    .from('import_held' as never)
    .delete()
    .in('listing_id', ids)
  if (error && !NO_TABLE.has(error.code)) {
    console.error('[deleteAccount] kept import finds delete failed:', error)
  }
}

/**
 * Permanently delete the signed-in user's account.
 *
 * Data handling follows docs/blacqlist/architecture/security-and-privacy-plan.md
 * ("Account Deletion") and the live Privacy Policy §7. The database FK design does
 * most of the work on `auth.admin.deleteUser`:
 *   - CASCADE  → profiles, user_roles, saves, receipt_uploads rows are removed
 *   - SET NULL → owned listings survive but become unclaimed; authorship/audit/
 *                analytics references lose their link to the person; spend_events
 *                stay with no account on them (Privacy §7: not retroactively removed)
 *
 * Five things the bare cascade does NOT cover, handled explicitly here:
 *   0. A paid plan (Terms 13.9): its Stripe subscriptions are cancelled and its
 *      pages dropped to free FIRST, while the rows linking the user to Stripe
 *      still exist (ticket 243). If that fails, the account is kept.
 *   0b. Private details on rows that outlive the account (ticket 492): documents
 *      sent to claim or verify a business, and the contact details on claims and
 *      booking requests. If that fails, the account is kept too, because once the
 *      user is gone nothing says which rows were theirs.
 *   1. Reviews (reviewer_user_id is SET NULL) — the spec says *remove* the user's
 *      reviews, so we delete them before deleting the auth user.
 *   1b. What the website import kept for after an upgrade (`import_held`, ticket
 *      475) hangs off the listing, which survives unclaimed. Left alone, the next
 *      owner to claim the page would see it, so it goes before the auth user.
 *   2. Storage objects do not cascade — receipt images and the avatar are removed
 *      best-effort (the PII rows are already gone, so a storage hiccup must not
 *      block or fail the deletion the user asked for).
 */
export async function deleteAccountAction(
  _prev: DeleteAccountState,
  formData: FormData
): Promise<DeleteAccountState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/sign-in')

  // Destructive-op guard: require the user to type DELETE.
  const confirmation = formData.get('confirm')?.toString().trim()
  if (confirmation !== 'DELETE') {
    return { error: 'Type DELETE to confirm.' }
  }

  const userId = user.id
  const service = createServiceClient()

  // 0) Cancel the paid plan before anything is deleted. Deleting the user
  //    cascades away the only rows that say which Stripe subscriptions are
  //    theirs, so a failure here must stop the deletion.
  try {
    await cancelPlansForDeletedAccount(service, { id: userId, email: user.email })
  } catch (err) {
    console.error('[deleteAccount] plan cancel failed; account kept:', { userId, err })
    return {
      error:
        "We couldn't cancel your paid plan, so your account wasn't deleted. Please try again, or email privacy@theblacqlist.com.",
    }
  }

  try {
    await clearPrivateRecords(service, userId)
  } catch (err) {
    console.error('[deleteAccount] private records not cleared; account kept:', { userId, err })
    return {
      error:
        "We couldn't remove your documents and contact details, so your account wasn't deleted. Please try again, or email privacy@theblacqlist.com.",
    }
  }

  // Paths collected before the auth-user delete cascades the rows away.
  let receiptPaths: string[] = []
  let avatarPath: string | null = null

  try {
    // 1) Collect storage paths while the owning rows still exist.
    const { data: receipts } = await service
      .from('receipt_uploads')
      .select('file_path')
      .eq('user_id', userId)
    receiptPaths = (receipts ?? [])
      .map((r) => r.file_path)
      .filter((p): p is string => Boolean(p))

    const { data: profile } = await service
      .from('profiles')
      .select('avatar_url')
      .eq('id', userId)
      .maybeSingle()
    avatarPath = profile?.avatar_url ?? null

    // 2) Reviews are SET NULL on user delete (anonymize) — but the data-handling
    //    spec says remove the user's reviews. Do it explicitly.
    const { error: reviewsErr } = await service
      .from('reviews')
      .delete()
      .eq('reviewer_user_id', userId)
    if (reviewsErr) {
      // Log but don't abort — the auth delete below is what matters; a stuck
      // review would surface as the deleteUser error and we want to see both.
      console.error('[deleteAccount] reviews delete failed:', reviewsErr)
    }

    // 2b) Delete the user's saves HERE, as the service role, before the auth
    //     delete. `saves` CASCADE-deletes when the auth user is removed, which
    //     fires the `saves_update_listing_save_count` trigger (an UPDATE on
    //     public.listings). auth.admin.deleteUser runs as `supabase_auth_admin`,
    //     which has no privileges on public tables, so that trigger raised
    //     "permission denied for table listings" and aborted the whole delete
    //     ("Database error deleting user"). Deleting saves as the service role
    //     (which is privileged) fires the trigger cleanly, leaving nothing for
    //     the auth-user cascade to trip over.
    const { error: savesErr } = await service.from('saves').delete().eq('user_id', userId)
    if (savesErr) {
      console.error('[deleteAccount] saves delete failed:', savesErr)
    }

    // 2c) Remove what the import kept for this owner's pages (ticket 475). It
    //     must run while the pages still name the owner.
    await deleteHeldFinds(service, userId)

    // 3) Delete the auth user. FK cascades/SET NULLs handle the relational cleanup.
    const { error: deleteErr } = await service.auth.admin.deleteUser(userId)
    if (deleteErr) {
      // Surface the real cause server-side (Vercel runtime logs / Sentry). The
      // user message stays generic; the actual Postgres/Auth error is what we
      // need to fix a failed deletion (e.g. a blocking FK or trigger).
      console.error('[deleteAccount] auth.admin.deleteUser failed:', {
        userId,
        message: deleteErr.message,
        status: (deleteErr as { status?: number }).status,
        code: (deleteErr as { code?: string }).code,
        error: deleteErr,
      })
      return {
        error:
          'We could not delete your account right now. Please try again, or email privacy@theblacqlist.com.',
      }
    }
  } catch {
    return {
      error: 'Something went wrong. Please try again, or email privacy@theblacqlist.com.',
    }
  }

  // 4) Best-effort storage cleanup + session clear — never blocks the redirect.
  //    'receipt-uploads' is the only receipt bucket that has ever existed; the
  //    old 'receipts' name was a write path pointing at nothing. The avatar
  //    bucket may not exist yet.
  try {
    if (receiptPaths.length > 0) {
      await service.storage.from('receipt-uploads').remove(receiptPaths)
    }
    if (avatarPath) {
      await service.storage.from('avatars').remove([avatarPath])
    }
    await supabase.auth.signOut()
  } catch {
    // PII rows are already deleted above; storage/sign-out cleanup is non-blocking.
  }

  redirect('/sign-in?deleted=1')
}
