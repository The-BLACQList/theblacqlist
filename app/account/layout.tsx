import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { SignedInFrame } from '@/components/account/SignedInFrame'
import { getShellData } from '@/lib/account/shellData'

/**
 * Every /account page sits in the one signed-in frame (ticket 252), the same
 * menu the /dashboard pages use. Sub-pages render content only.
 */
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await getRequestUser()

  if (!user) redirect('/sign-in?next=/account')

  const data = await getShellData(user)
  return <SignedInFrame data={data}>{children}</SignedInFrame>
}
