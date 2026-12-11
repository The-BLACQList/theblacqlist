'use server'

import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { getOwnerSession } from '@/lib/dashboard/guard'
import { shareCardCookieName } from '@/lib/dashboard/shareCard'

/**
 * Not Now on the "Your Page Is Ready" card (ticket 359). A cookie, not a
 * column: it only hides a prompt, and Share Your Page stays in Quick Actions.
 */
export async function closeShareCardAction(formData: FormData): Promise<void> {
  const owner = await getOwnerSession()
  if (!owner) return
  const name = shareCardCookieName(formData.get('listing_id')?.toString() ?? '')
  if (!name) return
  const jar = await cookies()
  jar.set(name, '1', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/dashboard',
    maxAge: 60 * 60 * 24 * 365,
  })
  revalidatePath('/dashboard')
}
