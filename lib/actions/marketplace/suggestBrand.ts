'use server'

import { headers } from 'next/headers'
import { after } from 'next/server'

import { getAppUrl } from '@/lib/env'
import { sendEmail } from '@/lib/email/resend'
import { SUPPORT_EMAIL } from '@/lib/email/support'
import { ProblemReportNotificationEmail } from '@/lib/email/templates/problem-report-notification'
import { brandSuggestionBody, brandSuggestionSchema, departmentPath } from '@/lib/marketplace/brandSuggestion'
import { DEPARTMENT_LABELS, type ProductDepartment } from '@/lib/marketplace/departments'
import { isHoneypotTripped } from '@/lib/security/honeypot'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { TURNSTILE_ERROR, verifyTurnstileFormData } from '@/lib/security/turnstile'
import { createClient, createServiceClient } from '@/lib/supabase/server'

// Ticket 216: Suggest a Brand on an empty department page. Open to signed-out
// shoppers, so it carries the same guards as a listing correction: the
// honeypot, Turnstile and 5 per 10 minutes per account or IP. The row goes to
// problem_reports (no new table) and support@ gets one email after the
// response, as with Report a Problem.

export type SuggestBrandState =
  | { ok: true }
  | { ok: false; error?: string; fieldErrors?: Partial<Record<'department' | 'brand_name' | 'link' | 'note', string>> }
  | null

const RATE_LIMIT = 5
const RATE_WINDOW_SECONDS = 10 * 60

export async function suggestBrandAction(_prev: SuggestBrandState, formData: FormData): Promise<SuggestBrandState> {
  // A bot that filled the hidden field sees the thank-you and nothing is saved.
  if (isHoneypotTripped(formData)) return { ok: true }

  if (!(await verifyTurnstileFormData(formData))) return { ok: false, error: TURNSTILE_ERROR }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  // Charged before validation, so a script sending junk still spends budget.
  const allowed = await checkRateLimit({
    bucket: 'brand_suggestion',
    identifier: user ? `user:${user.id}` : `ip:${getClientIp(await headers())}`,
    limit: RATE_LIMIT,
    windowSeconds: RATE_WINDOW_SECONDS,
  })
  if (!allowed) {
    return { ok: false, error: 'You have sent a few already. Give it a few minutes and try again.' }
  }

  const parsed = brandSuggestionSchema.safeParse({
    department: formData.get('department')?.toString() ?? '',
    brand_name: formData.get('brand_name')?.toString() ?? '',
    link: formData.get('link')?.toString() ?? '',
    note: formData.get('note')?.toString() ?? '',
  })
  if (!parsed.success) {
    const fieldErrors: NonNullable<Extract<SuggestBrandState, { ok: false }>['fieldErrors']> = {}
    for (const issue of parsed.error.issues) {
      const key = issue.path[0]
      if ((key === 'department' || key === 'brand_name' || key === 'link' || key === 'note') && !fieldErrors[key]) {
        fieldErrors[key] = issue.message
      }
    }
    if (Object.keys(fieldErrors).length === 0) return { ok: false, error: 'Please check the form and try again.' }
    return { ok: false, fieldErrors }
  }

  const department = parsed.data.department as ProductDepartment
  const pagePath = departmentPath(department)
  const body = brandSuggestionBody(parsed.data)
  const userAgent = (await headers()).get('user-agent')?.slice(0, 512) ?? null

  const { error } = await createServiceClient().from('problem_reports').insert({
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
      subject: `New Brand Suggestion: ${DEPARTMENT_LABELS[department]}`,
      react: ProblemReportNotificationEmail({
        kind: 'brand_suggestion',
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
