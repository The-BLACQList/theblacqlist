import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { SignedInFrame } from '@/components/account/SignedInFrame'
import { loadShellData } from '@/lib/account/shellData'

/**
 * Every /account page sits in the one signed-in frame (ticket 252), the same
 * menu the /dashboard pages use. Sub-pages render content only.
 */
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const [supabase, user] = await Promise.all([createClient(), getRequestUser()])

  if (!user) redirect('/sign-in?next=/account')

  const data = await loadShellData(supabase, user)
  return <SignedInFrame data={data}>{children}</SignedInFrame>
}
