'use server'

import { headers } from 'next/headers'
import { after } from 'next/server'

import { getAppUrl } from '@/lib/env'
import { sendEmail } from '@/lib/email/resend'
import { SUPPORT_EMAIL } from '@/lib/email/support'
import { ProblemReportNotificationEmail } from '@/lib/email/templates/problem-report-notification'
import { storeSuggestionBody, storeSuggestionSchema } from '@/lib/marketplace/brandSuggestion'
import { productHref } from '@/lib/marketplace/shopItem'
import { isHoneypotTripped } from '@/lib/security/honeypot'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { TURNSTILE_ERROR, verifyTurnstileFormData } from '@/lib/security/turnstile'
import { createClient, createServiceClient } from '@/lib/supabase/server'

// Ticket 217: Suggest a Store, from a product page with no stores reported,
// and (405) from the Shop home's Find It Near You with no product.
// The same guards and inbox as Suggest a Brand (216): honeypot, Turnstile,
// 5 per 10 minutes, one problem_reports row and one email to support@. The
// product's name in the body is read here from the slug, never taken from
// the form.

export type SuggestStoreState =
  | { ok: true }
  | { ok: false; error?: string; fieldErrors?: Partial<Record<'store_name' | 'where' | 'note', string>> }
  | null

const RATE_LIMIT = 5
const RATE_WINDOW_SECONDS = 10 * 60

export async function suggestStoreAction(_prev: SuggestStoreState, formData: FormData): Promise<SuggestStoreState> {
  if (isHoneypotTripped(formData)) return { ok: true }

  if (!(await verifyTurnstileFormData(formData))) return { ok: false, error: TURNSTILE_ERROR }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const allowed = await checkRateLimit({
    bucket: 'store_suggestion',
    identifier: user ? `user:${user.id}` : `ip:${getClientIp(await headers())}`,
    limit: RATE_LIMIT,
    windowSeconds: RATE_WINDOW_SECONDS,
  })
  if (!allowed) {
    return { ok: false, error: 'You have sent a few already. Give it a few minutes and try again.' }
  }

  const parsed = storeSuggestionSchema.safeParse({
    product_slug: formData.get('product_slug')?.toString() ?? '',
    store_name: formData.get('store_name')?.toString() ?? '',
    where: formData.get('where')?.toString() ?? '',
    note: formData.get('note')?.toString() ?? '',
  })
  if (!parsed.success) {
    const fieldErrors: NonNullable<Extract<SuggestStoreState, { ok: false }>['fieldErrors']> = {}
    for (const issue of parsed.error.issues) {
      const key = issue.path[0]
      if ((key === 'store_name' || key === 'where' || key === 'note') && !fieldErrors[key]) {
        fieldErrors[key] = issue.message
      }
    }
    if (Object.keys(fieldErrors).length === 0) return { ok: false, error: 'Please check the form and try again.' }
    return { ok: false, fieldErrors }
  }

  const db = createServiceClient()
  // No slug: sent from the Shop home (405), for no one product.
  let product: { name: string; global_slug: string } | null = null
  if (parsed.data.product_slug) {
    const { data, error: readError } = await db
      .from('directory_products')
      .select('name, global_slug')
      .eq('global_slug', parsed.data.product_slug)
      .eq('status', 'listed')
      .maybeSingle()
    if (readError) return { ok: false, error: 'We couldn’t send that just now. Please try again.' }
    if (!data) return { ok: false, error: 'Please reload the page and try again.' }
    product = data
  }

  const pagePath = product ? productHref(product.global_slug) : '/marketplace'
  const body = storeSuggestionBody({ ...parsed.data, product_name: product?.name ?? null })
  const userAgent = (await headers()).get('user-agent')?.slice(0, 512) ?? null

  const { error } = await db.from('problem_reports').insert({
    user_id: user?.id ?? null,
    role: null,
    page_path: pagePath,
    user_agent: userAgent,
    body,
  })
  if (error) return { ok: false, error: 'We couldn’t send that just now. Please try again.' }

  const reporterEmail = user?.email ?? null
  after(() =>
    sendEmail({
      to: SUPPORT_EMAIL,
      subject: product ? `New Store Suggestion: ${product.name}` : 'New Store Suggestion: Shop Home',
      react: ProblemReportNotificationEmail({
        kind: 'store_suggestion',
        pagePath,
        body,
        role: null,
        reporterEmail,
        adminUrl: `${getAppUrl()}/admin/feedback`,
      }),
      ...(reporterEmail ? { replyTo: reporterEmail } : {}),
    })
  )

  return { ok: true }
}
