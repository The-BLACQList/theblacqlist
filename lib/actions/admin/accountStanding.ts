'use server'

// Ticket 303: an admin restricts, bans or lifts an account, and records the
// one appeal. Founder rules of 2026-12-01 (/guidelines):
//   racist or discriminatory language or behavior  -> Ban
//   behavior against uplifting Black-owned businesses -> Restrict
// A person always decides: these actions are the only way an account's
// standing changes. Reports and checks only add to the queue.
//
// The database functions (20261211000000_account_standing.sql) write the
// standing, the content changes and the audit row together or not at all.
// Sign-in, sessions and the paid plan live outside the database, so they run
// here afterwards. Ban is safe to press again: an account that is already
// banned gets those outside steps re-run (no second email), so a half-done ban
// can be finished.

import { revalidatePath } from 'next/cache'
import { getAdminRole, getAdminSession, writeAuditLog } from '@/lib/admin/guard'
import { getAccountStanding } from '@/lib/account/standing'
import {
  BAN_CONFIRM_WORD,
  BAN_DURATION,
  formatAppealDate,
  GUIDELINES_URL,
  NOTE_MAX,
  parseStandingInput,
  STANDING_REASON_PLAIN,
} from '@/lib/account/standingRules'
import { sendEmail } from '@/lib/email/resend'
import { ACCOUNT_BANNED_SUBJECT, AccountBannedEmail } from '@/lib/email/templates/account-banned'
import { ACCOUNT_RESTRICTED_SUBJECT, AccountRestrictedEmail } from '@/lib/email/templates/account-restricted'
import {
  ACCOUNT_STANDING_LIFTED_SUBJECT,
  AccountStandingLiftedEmail,
} from '@/lib/email/templates/account-standing-lifted'
import { isUuid } from '@/lib/messaging/rules'
import { cancelPlansForDeletedAccount } from '@/lib/services/billing/accountDeletion'
import { createServiceClient } from '@/lib/supabase/server'

export type StandingActionState = { success: true; message: string } | { error: string } | null

const NO_PERMISSION = 'You do not have permission to perform this action.'
const NOTHING_CHANGED = 'Nothing was changed. Please try again.'

type Service = ReturnType<typeof createServiceClient>

interface Target {
  id: string
  email: string | null
}

/** The account being acted on. Refuses yourself and other admins. */
async function loadTarget(
  service: Service,
  adminId: string,
  rawUserId: FormDataEntryValue | null
): Promise<{ ok: true; target: Target } | { ok: false; error: string }> {
  const userId = rawUserId?.toString().trim() ?? ''
  if (!isUuid(userId)) return { ok: false, error: 'Missing account.' }
  if (userId === adminId) return { ok: false, error: 'You can’t change your own standing.' }
  if (await getAdminRole(userId)) {
    return { ok: false, error: 'This account is an admin. Remove its admin role first.' }
  }
  const { data, error } = await service.auth.admin.getUserById(userId)
  if (error || !data?.user) return { ok: false, error: 'Account not found.' }
  return { ok: true, target: { id: userId, email: data.user.email ?? null } }
}

function queueIdFrom(formData: FormData): string | null {
  const raw = formData.get('queue_id')?.toString().trim() ?? ''
  return isUuid(raw) ? raw : null
}

/** Pages may be listed anywhere (home, city, search, map), as in unpublishPage.ts. */
function refreshEverywhere(userId: string) {
  revalidatePath('/', 'layout')
  revalidatePath('/api/map/listings')
  revalidatePath('/sitemap.xml')
  revalidatePath(`/admin/users/${userId}`)
}

function appealByLabel(): string {
  return formatAppealDate(new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString())
}

// ─── Restrict ────────────────────────────────────────────────────────────────

export async function restrictAccountAction(
  _prev: StandingActionState,
  formData: FormData
): Promise<StandingActionState> {
  const admin = await getAdminSession()
  if (!admin) return { error: NO_PERMISSION }

  const input = parseStandingInput(formData)
  if (!input.ok) return { error: input.error }

  const service = createServiceClient()
  const loaded = await loadTarget(service, admin.user.id, formData.get('user_id'))
  if (!loaded.ok) return { error: loaded.error }
  const { target } = loaded

  const { data, error } = await service.rpc('admin_restrict_account', {
    p_user_id: target.id,
    p_admin_id: admin.user.id,
    p_reason_code: input.reasonCode,
    p_note: input.note,
    p_queue_item_id: queueIdFrom(formData),
  })
  if (error) {
    console.error('[restrictAccount] failed:', error.message)
    return { error: NOTHING_CHANGED }
  }
  if (data === 'already_restricted') return { error: 'This account is already restricted.' }
  if (data === 'already_banned') return { error: 'This account is banned. Lift the ban first.' }
  if (data !== 'ok') return { error: NOTHING_CHANGED }

  if (target.email) {
    await sendEmail({
      to: target.email,
      subject: ACCOUNT_RESTRICTED_SUBJECT,
      react: AccountRestrictedEmail({
        reasonPlain: STANDING_REASON_PLAIN[input.reasonCode],
        appealBy: appealByLabel(),
        guidelinesUrl: GUIDELINES_URL,
      }),
    })
  }

  refreshEverywhere(target.id)
  return {
    success: true,
    message: target.email ? 'Restricted. We emailed them the reason.' : 'Restricted. This account has no email on file.',
  }
}

// ─── Ban ─────────────────────────────────────────────────────────────────────

export async function banAccountAction(
  _prev: StandingActionState,
  formData: FormData
): Promise<StandingActionState> {
  const admin = await getAdminSession()
  if (!admin) return { error: NO_PERMISSION }

  const input = parseStandingInput(formData)
  if (!input.ok) return { error: input.error }
  if ((formData.get('confirm')?.toString().trim() ?? '') !== BAN_CONFIRM_WORD) {
    return { error: `Type ${BAN_CONFIRM_WORD} to confirm.` }
  }

  const service = createServiceClient()
  const loaded = await loadTarget(service, admin.user.id, formData.get('user_id'))
  if (!loaded.ok) return { error: loaded.error }
  const { target } = loaded

  const { data, error } = await service.rpc('admin_ban_account', {
    p_user_id: target.id,
    p_admin_id: admin.user.id,
    p_reason_code: input.reasonCode,
    p_note: input.note,
    p_queue_item_id: queueIdFrom(formData),
  })
  if (error) {
    console.error('[banAccount] failed:', error.message)
    return { error: NOTHING_CHANGED }
  }
  if (data !== 'ok' && data !== 'already_banned') return { error: NOTHING_CHANGED }
  const fresh = data === 'ok'

  const outside = await finishBan(service, admin.user.id, target)
  refreshEverywhere(target.id)
  if (!outside.ok) return { error: outside.error }

  if (fresh && target.email) {
    await sendEmail({
      to: target.email,
      subject: ACCOUNT_BANNED_SUBJECT,
      react: AccountBannedEmail({
        reasonPlain: STANDING_REASON_PLAIN[input.reasonCode],
        appealBy: appealByLabel(),
        planEnded: outside.plansCanceled > 0,
        guidelinesUrl: GUIDELINES_URL,
      }),
    })
  }

  if (!fresh) return { success: true, message: 'Already banned. Sign-in block, sign-out and plan cancel were run again.' }
  return {
    success: true,
    message: target.email ? 'Banned. We emailed them the reason.' : 'Banned. This account has no email on file.',
  }
}

/**
 * The steps outside the database: block sign-in, end every session, end the
 * paid plan (no refund). Each is safe to run twice.
 */
async function finishBan(
  service: Service,
  adminId: string,
  target: Target
): Promise<{ ok: true; plansCanceled: number } | { ok: false; error: string }> {
  const { error: banError } = await service.auth.admin.updateUserById(target.id, { ban_duration: BAN_DURATION })
  if (banError) {
    console.error('[banAccount] sign-in block failed:', banError.message)
    return { ok: false, error: 'Banned in our records, but sign-in could not be blocked. Press Ban Account again.' }
  }

  const { error: sessionError } = await service.rpc('admin_end_sessions', { p_user_id: target.id })
  if (sessionError) {
    console.error('[banAccount] sign-out failed:', sessionError.message)
    return { ok: false, error: 'Banned and sign-in blocked, but open sessions could not be ended. Press Ban Account again.' }
  }

  let plansCanceled = 0
  try {
    const result = await cancelPlansForDeletedAccount(service, target, { reason: 'account_banned' })
    plansCanceled = result.canceled.length
  } catch (err) {
    console.error('[banAccount] plan cancel failed:', err)
    return { ok: false, error: 'Banned and signed out, but the paid plan could not be cancelled. Press Ban Account again.' }
  }

  void writeAuditLog({
    adminUserId: adminId,
    action: 'ban_account_signin_blocked',
    targetTable: 'account_standing',
    targetId: target.id,
    afterState: { ban_duration: BAN_DURATION, sessions_ended: true, plans_canceled: plansCanceled },
  })
  return { ok: true, plansCanceled }
}

// ─── Lift ────────────────────────────────────────────────────────────────────

export async function liftStandingAction(
  _prev: StandingActionState,
  formData: FormData
): Promise<StandingActionState> {
  const admin = await getAdminSession()
  if (!admin) return { error: NO_PERMISSION }

  const note = (formData.get('note')?.toString() ?? '').trim()
  if (!note) return { error: 'Add a note saying why.' }
  if (note.length > NOTE_MAX) return { error: `Keep the note under ${NOTE_MAX} characters.` }

  const service = createServiceClient()
  const loaded = await loadTarget(service, admin.user.id, formData.get('user_id'))
  if (!loaded.ok) return { error: loaded.error }
  const { target } = loaded

  let was: 'restricted' | 'banned'
  try {
    const current = await getAccountStanding(service, target.id)
    if (!current || current.lifted_at) return { error: 'This account is in good standing.' }
    was = current.status === 'banned' ? 'banned' : 'restricted'
  } catch {
    return { error: NOTHING_CHANGED }
  }

  const { data, error } = await service.rpc('admin_lift_standing', {
    p_user_id: target.id,
    p_admin_id: admin.user.id,
    p_note: note,
  })
  if (error) {
    console.error('[liftStanding] failed:', error.message)
    return { error: NOTHING_CHANGED }
  }
  if (data === 'not_found') return { error: 'This account is in good standing.' }
  if (data !== 'ok') return { error: NOTHING_CHANGED }

  if (was === 'banned') {
    const { error: unbanError } = await service.auth.admin.updateUserById(target.id, { ban_duration: 'none' })
    if (unbanError) {
      console.error('[liftStanding] sign-in unblock failed:', unbanError.message)
      refreshEverywhere(target.id)
      return {
        error: 'The ban is lifted in our records, but sign-in is still blocked. Ask an engineer to clear it in Supabase Auth.',
      }
    }
  }

  if (target.email) {
    await sendEmail({
      to: target.email,
      subject: ACCOUNT_STANDING_LIFTED_SUBJECT,
      react: AccountStandingLiftedEmail({ was, guidelinesUrl: GUIDELINES_URL }),
    })
  }

  refreshEverywhere(target.id)
  return {
    success: true,
    message:
      was === 'banned'
        ? 'Ban lifted. They can sign in again. Hidden pages stay down until you Put Back each one.'
        : 'Restriction lifted. Their pages are back in Discover and search.',
  }
}

// ─── Appeal received ─────────────────────────────────────────────────────────

const APPEAL_REFUSALS: Record<string, string> = {
  not_found: 'This account is in good standing.',
  already_received: 'An appeal is already recorded. There is only one.',
  too_late: 'The 14 days to appeal have passed.',
}

export async function appealReceivedAction(
  _prev: StandingActionState,
  formData: FormData
): Promise<StandingActionState> {
  const admin = await getAdminSession()
  if (!admin) return { error: NO_PERMISSION }

  const userId = formData.get('user_id')?.toString().trim() ?? ''
  if (!isUuid(userId)) return { error: 'Missing account.' }

  const { data, error } = await createServiceClient().rpc('admin_standing_appeal_received', {
    p_user_id: userId,
    p_admin_id: admin.user.id,
  })
  if (error) {
    console.error('[appealReceived] failed:', error.message)
    return { error: NOTHING_CHANGED }
  }
  if (data !== 'ok') return { error: APPEAL_REFUSALS[data] ?? NOTHING_CHANGED }

  revalidatePath(`/admin/users/${userId}`)
  return { success: true, message: 'Appeal recorded. Reply to them with the final answer, then Lift or leave it.' }
}
