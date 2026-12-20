'use server'

import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'

import { isOwnerBlock, OWNER_HIDE_COOKIE, parseHidden, serializeHidden } from '@/lib/account/refresh/owner'

/**
 * Ticket 412: the off switches on the owner's /account. Hide or Show the page
 * checklist (O1) or This Week vs Last (O2) for this browser. A cookie, so no
 * migration; nothing about the owner's page or data changes.
 */
export async function setOwnerBlockAction(formData: FormData): Promise<void> {
  const block = formData.get('block')
  if (!isOwnerBlock(block)) return
  const jar = await cookies()
  const hidden = parseHidden(jar.get(OWNER_HIDE_COOKIE)?.value)
  if (formData.get('hide') === '1') hidden.add(block)
  else hidden.delete(block)
  jar.set(OWNER_HIDE_COOKIE, serializeHidden(hidden), {
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
  })
  revalidatePath('/account')
}
